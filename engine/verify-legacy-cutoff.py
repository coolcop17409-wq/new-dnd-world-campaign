"""Verify exact historical cutoff preservation, without replaying or authenticating old dice."""
import json, hashlib, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def require(value,msg):
    if not value: raise ValueError(msg)
def read(p):return json.loads((ROOT/p).read_text(encoding="utf-8"))
def tree(rev):
    raw=subprocess.check_output(["git","ls-tree","-r","-z",rev,"--","automation/recovery/chunks"],cwd=ROOT)
    return {line.split(b"\t",1)[1].decode():line.split(b"\t",1)[0].split()[2].decode() for line in raw.split(b"\0") if line}
def blob(path):
    raw=(ROOT/path).read_bytes()
    return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
def main():
    idx=read("archive/continuity/accepted-d325-d462/index.json")
    verified=read("archive/continuity/accepted-d325-d462/verification.json")
    require(verified["status"]=="PASS","Verified historical receipt required")
    prior=tree(verified["tested_commit"]);current=tree("HEAD")
    require(len(prior)==verified["all_original_chunk_files_unchanged"],"Verified original count mismatch")
    require(all(current.get(p)==sha for p,sha in prior.items()),"Historical original changed or removed")
    sources,archives,seen,chain={},{},set(),[]
    mismatches=[]
    for n,row in enumerate(idx["records"],1):
        require(row["sequence"]==n and row["event_id"] not in seen,"Archive sequence/duplicate")
        seen.add(row["event_id"]);p=row["source"];a=row["archive"]
        if p not in sources:
            require(blob(p)==row["source_blob"]==current[p],"Exact source blob mismatch: "+p)
            sources[p]=read(p);chain.append(p)
        if a not in archives:
            archives[a]={x["sequence"]:x for x in read(a)["events"]}
        original=sources[p];arch=archives[a][n]
        require(arch["chunk_index"]==len(chain)-1,"Archive chunk sequence mismatch: "+str(n))
        matches=[e for e in original["events"] if e["event_id"]==row["event_id"]]
        require(len(matches)==1,"Missing or duplicate event within original: "+row["event_id"])
        ev=matches[0]
        if ev!=arch["event"] or ev["event_id"]!=row["event_id"] or ev["owner_paths"]!=row["owner_paths"]:
            mismatches.append({"event_id":row["event_id"],"source":p,"archive":a,"source_blob":row["source_blob"],"archive_blob":blob(a),"added_keys":sorted(set(arch["event"])-set(ev)),"removed_keys":sorted(set(ev)-set(arch["event"])),"changed_keys":sorted(k for k in set(ev)&set(arch["event"]) if ev[k]!=arch["event"][k]),"owner_match":ev["owner_paths"]==row["owner_paths"]})
        require(arch["source"]==p and arch["source_blob"]==row["source_blob"] and arch["request_id"]==original["request_id"] and arch["source_checkpoint"]==original["source_checkpoint"] and arch["destination_checkpoint"]==original["destination_checkpoint"],"Archived provenance mismatch")
    require(len(sources)==idx["originals"]==verified["originals"] and len(seen)==idx["events"]==verified["events"],"Cutoff coverage mismatch")
    require(sources[chain[0]]["source_checkpoint"]==idx["source_checkpoint"] and sources[chain[-1]]["destination_checkpoint"]==idx["destination_checkpoint"],"Cutoff endpoints differ")
    for a,b in zip(chain,chain[1:]):
        require(sources[a]["destination_checkpoint"]==sources[b]["source_checkpoint"],"Corrected chain gap "+b)
    require(sum(len(x["events"]) for x in sources.values())==len(seen),"Archive omits an accepted event")
    if mismatches:
        print("HISTORICAL_DIFFERENCES "+json.dumps(mismatches),flush=True)
        raise ValueError("Archived event object discrepancies: "+str(len(mismatches)))
    print("HISTORICAL_CUTOFF "+json.dumps({"status":"PASS","exact_events":len(seen),"exact_originals":len(sources),"original_blobs_unchanged":len(prior),"new_gameplay_events":0,"historical_rng_authentication":"not claimed"}))
if __name__=="__main__":main()
