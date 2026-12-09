#!/usr/bin/env python3
"""Incremental verification planner. Read-only, no game events or owner writes.

A watermark is a scoped validator receipt, not a claim that all narrative,
accounting, or cross-domain obligations are complete. Pending accepted originals
always take precedence. Only actual successful validator executions create receipts.
"""
from __future__ import annotations
import argparse, fnmatch, hashlib, json, re, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG = "automation/jobs/domain-validation.json"
WATERMARKS = "automation/jobs/watermarks"
PROFILE = "campaigns/valenthia/profile.json"

def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], text=True)

def pinned_file(root, ref, path):
    return git(root, "show", ref + ":" + path)

def tree_at(root, ref):
    return {p: meta.split()[2] for record in git(root, "ls-tree", "-r", "-z", ref).split("\0") if record for meta,p in [record.split("\t", 1)]}

def read_head(root, ref, profile, tree):
    head=json.loads(pinned_file(root,ref,profile["live_root"]+"/current.json"))
    m=head.pop("history_storage",None)
    if m is None:
        return head
    if m["schema_version"]!=1 or m["campaign_id"]!=profile["campaign_id"]:
        raise ValueError("Compact history identity mismatch")
    turns=[]; events=[]; rng=[]; last=0
    for d in m["segments"]:
        if d["first_revision"]!=last+1 or d["last_revision"]<d["first_revision"] or not d["path"].startswith(profile["live_root"]+"/compact-history/") or tree.get(d["path"])!=d["sha"]:
            raise ValueError("Compact history pin/order mismatch")
        raw=pinned_file(root,ref,d["path"])
        data=raw.encode()
        if hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()!=d["sha"]:
            raise ValueError("Compact history blob mismatch")
        p=json.loads(raw)
        if p["campaign_id"]!=profile["campaign_id"] or p["first_revision"]!=d["first_revision"] or p["last_revision"]!=d["last_revision"] or len(p["turns"])!=d["last_revision"]-d["first_revision"]+1 or p["event_ids"]!=[e for t in p["turns"] for e in t["event_ids"]] or any(tree.get(t["path"])!=t["blob"] for t in p["turns"]):
            raise ValueError("Compact history segment mismatch")
        turns.extend(p["turns"]);events.extend(p["event_ids"]);rng.extend(p["rng_batch_ids"]);last=d["last_revision"]
    if (last,len(events),len(rng))!=(m["prefix_revision"],m["prefix_event_count"],m["prefix_rng_count"]):
        raise ValueError("Compact history prefix counts mismatch")
    head["turns"]=turns+head["turns"]
    head["new_event_ids"]=events+head["new_event_ids"]
    head["new_rng_batch_ids"]=rng+head["new_rng_batch_ids"]
    digest=hashlib.sha256(json.dumps({k:head[k] for k in ["turns","new_event_ids","new_rng_batch_ids"]},sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()).hexdigest()
    if digest!=m["full_digest"] or len(head["turns"])!=head["revision"]:
        raise ValueError("Compact history hydration mismatch")
    return head

def match(path, patterns):
    return any(fnmatch.fnmatchcase(path, p) for p in patterns)

def owner_cutoff(head, checkpoint):
    turns = head["turns"]
    if checkpoint == head["baseline_checkpoint"]:
        return 0
    hits = [i+1 for i,t in enumerate(turns) if t["destination_checkpoint"] == checkpoint]
    if len(hits) != 1:
        raise ValueError("Owner cutoff is outside the exact accepted chain")
    return hits[0]

def plan(head, checkpoint, tree, config, previous):
    cutoff = owner_cutoff(head, checkpoint)
    out = {}
    for domain,spec in config["domains"].items():
        selectors = spec["selectors"]
        dependencies = selectors + spec["dependency_selectors"] + config["global_dependencies"]
        pins = {p:blob for p,blob in sorted(tree.items()) if match(p, dependencies)}
        def touches(t):
            return domain == "continuity" or any(match(p, selectors) for p in t["owner_paths"])
        covered = [t["request_id"] for t in head["turns"][:cutoff] if touches(t)]
        pending = [dict(request_id=t["request_id"], event_ids=t["event_ids"], owner_paths=[p for p in t["owner_paths"] if match(p, selectors)]) for t in head["turns"][cutoff:] if touches(t)]
        covered_request = covered[-1] if covered else head["baseline_request_id"]
        old = previous.get(domain,{})
        old_pins = old.get("source_pins",{})
        changed = sorted(p for p in pins.keys() | old_pins.keys() if pins.get(p) != old_pins.get(p))
        commands = spec["validators"]
        proofs = old.get("checks",[])
        reusable = (old.get("schema_version")==1 and old.get("domain")==domain and old.get("status")=="PASS"
            and old.get("covered_request")==covered_request and old_pins==pins
            and isinstance(old.get("validated_commit"),str) and bool(commands)
            and len(proofs)==len(commands) and all(p.get("argv")==c and p.get("exit_code")==0 and re.fullmatch(r"[0-9a-f]{64}",p.get("output_sha256","")) for p,c in zip(proofs,commands)))
        status = "PENDING_PROJECTION" if pending else "UNCHANGED_VERIFIED" if reusable else "VALIDATION_REQUIRED" if commands else "SOURCE_REVIEW_REQUIRED"
        out[domain] = dict(status=status, covered_request=covered_request, source_pins=pins, changed_paths=changed, pending=pending, validators=commands)
    return out

def receipt(domain, row, ref, checks):
    if row["status"]!="VALIDATION_REQUIRED" or row["pending"]:
        raise ValueError("Cannot seal an unchanged, pending, or unsupported domain")
    if len(checks)!=len(row["validators"]) or not all(c["argv"]==a and c["exit_code"]==0 for c,a in zip(checks,row["validators"])):
        raise ValueError("Actual validator failure or incomplete evidence")
    return dict(schema_version=1,domain=domain,status="PASS",validated_commit=ref,covered_request=row["covered_request"],source_pins=row["source_pins"],checks=checks,scope="automated checks only; no gameplay advancement or full semantic audit")

def previous_receipts(root, ref, tree, config):
    prev = {}
    tested_snapshots = {}
    for name in config["domains"]:
        p = f"{WATERMARKS}/{name}.json"
        if p not in tree:
            continue
        try:
            value=json.loads(pinned_file(root,ref,p))
            tested=value["validated_commit"]
            if not re.fullmatch(r"[0-9a-f]{40}", tested):
                continue
            if subprocess.run(["git","-C",str(root),"merge-base","--is-ancestor",tested,ref],capture_output=True).returncode:
                continue
            # Verify the claimed source set against the exact tested commit,
            # not against only the current files or a self-described receipt.
            spec=config["domains"][name]
            deps=spec["selectors"]+spec["dependency_selectors"]+config["global_dependencies"]
            if tested not in tested_snapshots:
                oldtree=tree_at(root,tested)
                profile=json.loads(pinned_file(root,tested,PROFILE))
                oldhead=read_head(root,tested,profile,oldtree)
                oldowner=pinned_file(root,tested,profile["owner_checkpoint"])
                oldcheckpoint=re.search(r"CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)",oldowner)[1]
                tested_snapshots[tested]=(oldtree,plan(oldhead,oldcheckpoint,oldtree,config,{}))
            oldtree,oldplan=tested_snapshots[tested]
            expected={p:b for p,b in sorted(oldtree.items()) if match(p,deps)}
            if expected!=value.get("source_pins") or oldplan[name]["pending"] or oldplan[name]["covered_request"]!=value.get("covered_request"):
                continue
            prev[name]=value
        except (ValueError,KeyError,TypeError,subprocess.CalledProcessError):
            continue
    return prev

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--validate", action="store_true",help="Execute dirty supported scopes in an isolated checkout; print candidate receipts")
    parser.add_argument("--domain",action="append",help="Limit executed validators; plan still reports every domain")
    a=parser.parse_args()
    ref=git(ROOT,"rev-parse","HEAD").strip()
    tree=tree_at(ROOT,ref)
    config=json.loads(pinned_file(ROOT,ref,CONFIG))
    profile=json.loads(pinned_file(ROOT,ref,PROFILE))
    head=read_head(ROOT,ref,profile,tree)
    owner=pinned_file(ROOT,ref,profile["owner_checkpoint"])
    checkpoint=re.search(r"CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)",owner)[1]
    previous=previous_receipts(ROOT,ref,tree,config)
    result=plan(head,checkpoint,tree,config,previous)
    receipts={}; failures={}
    if a.validate:
        selected=set(a.domain or result)
        if not selected <= result.keys():
            raise ValueError("Unknown domain")
        dirty=[d for d,r in result.items() if d in selected and r["status"]=="VALIDATION_REQUIRED"]
        if dirty:
            with tempfile.TemporaryDirectory(prefix="campaign-validate-") as tmp:
                work=Path(tmp)/"checkout"
                git(ROOT,"worktree","add","--detach",str(work),ref)
                try:
                    for d in dirty:
                        checks=[]
                        for argv in result[d]["validators"]:
                            run=subprocess.run(argv,cwd=work,capture_output=True,timeout=180)
                            output=run.stdout+b"\n"+run.stderr
                            checks.append(dict(argv=argv,exit_code=run.returncode,output_sha256=hashlib.sha256(output).hexdigest()))
                            if run.returncode:
                                failures[d]={"argv":argv,"exit_code":run.returncode,"tail":output.decode("utf-8",errors="replace")[-2000:]}
                                break
                        if d not in failures:
                            receipts[d]=receipt(d,result[d],ref,checks)
                finally:
                    git(ROOT,"worktree","remove","--force",str(work))
    # Candidate receipts must be published only after existing guarded-write
    # checks prove their source pins still match. No tracked state is modified here.
    print(json.dumps(dict(schema_version=1,source_commit=ref,live_checkpoint=head["checkpoint"],owner_checkpoint=checkpoint,domains=result,verified_receipts=receipts,failures=failures,advances_gameplay=False),indent=2))
    return bool(failures)

if __name__=="__main__":
    raise SystemExit(main())
