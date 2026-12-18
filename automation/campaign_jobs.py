"""Trusted-main scheduler and PR transport. No AI execution or campaign owner writes."""
from __future__ import annotations
import base64
import hashlib
import importlib.util
import json
import os
import re
import urllib.error
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from automation.instance_jobs import route as instance_route

ROOT = "automation/jobs"
REPO = "coolcop17409-wq/new-dnd-world-campaign"
LANES = ("atlas", "estates", "quests", "shops", "maintenance")
TERMINAL = {"complete", "no_change", "blocked", "partial"}
ID = re.compile(r"JOB-(?:SCHEDULED|MANUAL|SMOKE)-[A-Z0-9-]{1,96}\Z")
PREFIX = "[CAMPAIGN-REPAIR] JOB "
REPORT = Path("reports/campaign-job-dispatch.json")
DELIVERY_TIMEOUT = timedelta(hours=2)
spec = importlib.util.spec_from_file_location("campaign_job_api", Path(__file__).parent / "handoffs/sync-repair/collect.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
API = module.API

def dumps(value):
    return json.dumps(value, indent=2, sort_keys=True) + "\n"

def load(api, path, ref="main"):
    obj = api.get_file(path, ref)
    if obj is None:
        return None, None
    return json.loads(base64.b64decode(obj["content"])), obj["sha"]

def request_path(rid):
    if not isinstance(rid, str) or not ID.fullmatch(rid):
        raise ValueError("invalid job ID")
    return f"{ROOT}/requests/{rid}.json"

def result_path(rid):
    request_path(rid)
    return f"{ROOT}/results/{rid}.json"

def definition(lane):
    if lane not in LANES:
        raise ValueError("unregistered job")
    return f"{ROOT}/definitions/{lane}.md"

def config(api):
    cfg, sha = load(api, f"{ROOT}/config.json")
    if (not cfg or cfg.get("schema_version") != 1 or set(cfg.get("jobs", {})) != set(LANES)
            or not isinstance(cfg.get("production_enabled"), bool)):
        raise ValueError("invalid campaign job configuration")
    ZoneInfo(cfg["timezone"])
    if "instance_registry" in cfg and (cfg["instance_registry"] != "campaigns/instance-registry.json" or cfg.get("campaign_id") != "valenthia"):
        raise ValueError("existing scheduler must use registered production campaign")
    for lane, entry in cfg["jobs"].items():
        if not isinstance(entry.get("enabled"), bool) or type(entry.get("hour")) is not int or not 0 <= entry["hour"] <= 23 or entry.get("minute") != 0:
            raise ValueError("invalid hourly job schedule: " + lane)
    if not str(cfg["activation_receipt"]).startswith("JOB-SMOKE-"):
        raise ValueError("activation must reference a smoke request")
    request_path(cfg["activation_receipt"])
    return cfg, sha

def activated(api, cfg):
    rid = cfg["activation_receipt"]
    req, req_sha = load(api, request_path(rid))
    receipt, _ = load(api, result_path(rid))
    return bool(cfg["production_enabled"] and req and receipt
                and req.get("request_id") == rid and req.get("lane") == "smoke"
                and receipt.get("request_id") == rid and receipt.get("lane") == "smoke"
                and receipt.get("request_sha") == req_sha
                and receipt.get("status") == "complete" and receipt.get("verified") is True
                and isinstance(receipt.get("pr_number"), int))

def due_ids(cfg, now, not_before=None):
    local = now.astimezone(ZoneInfo(cfg["timezone"]))
    for lane in sorted(LANES, key=lambda k: (cfg["jobs"][k]["hour"], k)):
        entry = cfg["jobs"][lane]
        slot = local.replace(hour=entry["hour"], minute=0, second=0, microsecond=0)
        if entry["enabled"] and slot <= local and (not_before is None or slot >= not_before):
            yield lane, f"JOB-SCHEDULED-{lane.upper()}-{local:%Y%m%d}"

def command(value, expected_id, cfg):
    allowed = {"schema_version", "id", "lane", "retry_of", "advances_gameplay", "campaign_id"}
    if (not isinstance(value, dict) or set(value) - allowed or value.get("schema_version") != 1
            or value.get("id") != expected_id or value.get("advances_gameplay") is not False):
        raise ValueError("invalid manual command")
    request_path(expected_id)
    lane = value.get("lane")
    if value.get("campaign_id", cfg.get("campaign_id", "valenthia")) != cfg.get("campaign_id", "valenthia"):
        raise ValueError("manual command targets an unported campaign")
    if lane == "smoke":
        if expected_id != cfg["activation_receipt"] or value.get("retry_of"):
            raise ValueError("smoke must match configured activation ID")
    elif lane not in LANES or not expected_id.startswith("JOB-MANUAL-"):
        raise ValueError("invalid manual lane or ID")
    retry = value.get("retry_of")
    if retry is not None:
        request_path(retry)
        if retry == expected_id:
            raise ValueError("retry cannot reference itself")
    return lane, retry

def all_open_jobs(api):
    for page in range(1, 101):
        rows = api.call("GET", f"pulls?state=open&per_page=100&page={page}")
        for pr in rows:
            if pr.get("head", {}).get("ref", "").startswith("campaign-job/"):
                yield pr
        if len(rows) < 100:
            return
    raise ValueError("open PR discovery limit exceeded")

def active_job(api, rid):
    for pr in all_open_jobs(api):
        title = pr.get("title", "")
        if not title.startswith(PREFIX):
            raise ValueError("unexpected job namespace PR; inspect #" + str(pr.get("number")))
        other = title[len(PREFIX):]
        if other == rid:
            continue
        receipt, _ = load(api, result_path(other))
        if not receipt or receipt.get("status") not in TERMINAL:
            return {"request_id": other, "pr_number": pr.get("number"), "status": (receipt or {}).get("status", "delivery_unknown")}
    return None

def find_transport(api, rid):
    branch = "campaign-job/" + rid.lower()
    head_filter = urllib.parse.quote(api.repo.split("/")[0] + ":" + branch, safe="")
    prs = api.call("GET", f"pulls?state=all&head={head_filter}&per_page=100")
    if len(prs) > 1:
        raise ValueError("duplicate transport branches/PRs")
    if prs:
        pr = prs[0]
        if pr.get("title") != PREFIX + rid or pr.get("base", {}).get("ref") != "main":
            raise ValueError("conflicting transport")
        return pr
    return None

def stable_create(api, path, document, message):
    base = api.head("main")
    existing, sha = load(api, path, base)
    if existing is not None:
        if existing != document:
            raise ValueError("immutable request conflict: " + path)
        return sha
    api.write("main", base, {path: dumps(document)}, message)
    actual, sha = load(api, path)
    if actual != document:
        raise ValueError("request readback mismatch")
    return sha

def queue(api, cfg, lane, rid, mode, retry_of=None, now=None):
    now = now or datetime.now(timezone.utc)
    path = request_path(rid)
    if mode not in {"scheduled", "manual", "smoke"} or (lane == "smoke") != (mode == "smoke"):
        raise ValueError("invalid job mode")
    if lane != "smoke" and lane not in LANES:
        raise ValueError("unknown lane")
    existing, req_sha = load(api, path)
    receipt, _ = load(api, result_path(rid))
    if receipt and receipt.get("status") in TERMINAL:
        return {"status": "terminal", "request_id": rid, "result_status": receipt["status"]}
    old_pr = find_transport(api, rid)
    if old_pr:
        return {"status": "delivery_pending" if old_pr["state"] == "open" else "blocked_closed_without_result",
                "request_id": rid, "pr_number": old_pr["number"], "url": old_pr["html_url"]}
    if lane == "smoke":
        if rid != cfg["activation_receipt"]:
            raise ValueError("unapproved smoke ID")
    elif not activated(api, cfg) or not cfg["jobs"][lane]["enabled"]:
        return {"status": "gated_or_paused", "request_id": rid}
    busy = active_job(api, rid)
    if busy:
        return {"status": "worker_busy_or_delivery_unknown", "request_id": rid, "blocking": busy}
    if retry_of:
        prior, _ = load(api, request_path(retry_of))
        result, _ = load(api, result_path(retry_of))
        if not prior or prior.get("lane") != lane or not result or result.get("status") not in {"partial", "blocked"}:
            raise ValueError("retry needs same-lane partial/blocked original receipt")
    if existing:
        if any(existing.get(k) != v for k, v in {"request_id": rid, "lane": lane, "mode": mode, "retry_of": retry_of, "advances_gameplay": False}.items()):
            raise ValueError("existing request does not match requested job")
        doc = existing
    else:
        base = api.head("main")
        doc = {"schema_version": 1, "request_id": rid, "lane": lane, "mode": mode,
               "created_at": now.isoformat(), "source_commit": base, "retry_of": retry_of,
               "advances_gameplay": False}
        if lane == "smoke":
            doc["definition_pins"] = {l: api.get_file(definition(l), base)["sha"] for l in LANES}
        else:
            doc["definition_path"] = definition(lane)
            doc["definition_sha"] = api.get_file(definition(lane), base)["sha"]
            if cfg.get("instance_registry"):
                registry, registry_pin = load(api, cfg["instance_registry"], base)
                doc["instance_route"] = instance_route(registry, cfg["campaign_id"], lane, lambda path: load(api, path, base))
                doc["instance_route"]["registry_blob"] = registry_pin
        req_sha = stable_create(api, path, doc, f"Queue campaign job {rid}")
    if not req_sha:
        raise ValueError("missing request blob")
    if doc.get("instance_route"):
        registry, registry_pin = load(api, cfg["instance_registry"])
        expected_route = instance_route(registry, cfg["campaign_id"], lane, lambda path: load(api, path))
        expected_route["registry_blob"] = registry_pin
        if doc["instance_route"] != expected_route:
            raise ValueError("instance route changed before dispatch; inspect and explicitly retry")
    if lane != "smoke" and api.get_file(definition(lane))["sha"] != doc["definition_sha"]:
        raise ValueError("definition changed before dispatch; inspect and explicitly retry")
    branch = "campaign-job/" + rid.lower()
    try:
        api.call("POST", "git/refs", {"ref": "refs/heads/" + branch, "sha": api.head("main")})
    except urllib.error.HTTPError as exc:
        if exc.code != 422:
            raise
        api.head(branch)
    marker_path = f"{ROOT}/transport/{rid}.json"
    marker = {"schema_version": 1, "request_id": rid, "request_sha": req_sha, "request_path": path}
    previous, _ = load(api, marker_path, branch)
    if previous is None:
        api.write(branch, api.head(branch), {marker_path: dumps(marker)}, f"Transport campaign job {rid}")
    elif previous != marker:
        raise ValueError("existing transport marker conflict")
    actual, _ = load(api, marker_path, branch)
    if actual != marker:
        raise ValueError("transport marker readback failed")
    # Exactly one marker change against main. No request-branch code or extra changes.
    comparison = api.call("GET", "compare/main..." + urllib.parse.quote(branch, safe=""))
    if [f["filename"] for f in comparison.get("files", [])] != [marker_path]:
        raise ValueError("transport branch contains unexpected changes")
    try:
        pr = api.call("POST", "pulls", {"title": PREFIX + rid, "head": branch, "base": "main", "draft": True,
                 "body": f"Repository-owned job transport only. Never merge. Request: `{path}`. Result: `{result_path(rid)}`. Worker must verify main request and read trusted main executor/definition. No gameplay advancement."})
    except urllib.error.HTTPError as exc:
        if exc.code != 422:
            raise
        pr = find_transport(api, rid)
        if not pr:
            raise
    return {"status": "dispatched_not_completed", "request_id": rid, "pr_number": pr["number"], "url": pr["html_url"], "request_sha": req_sha}

def pending_commands(api):
    rows = api.get_file(f"{ROOT}/commands") or []
    if not isinstance(rows, list) or len(rows) >= 1000:
        raise ValueError("manual command directory needs scoped archive")
    for obj in sorted(rows, key=lambda x: x["name"]):
        name = obj["name"]
        if obj.get("type") != "file" or not name.endswith(".json"):
            continue
        rid = name[:-5]
        request_path(rid)
        receipt, _ = load(api, result_path(rid))
        if receipt and receipt.get("status") in TERMINAL:
            continue
        value, _ = load(api, f"{ROOT}/commands/{name}")
        yield rid, value

def delivery_watchdog(api, cfg, now):
    """Fence a demonstrably unclaimed transport before one bounded re-delivery.
    Never retry a claimed, uncertain, completed, or partial specialist effect.
    The immutable request plus result absence are checked at the same main head.
    """
    for pr in all_open_jobs(api):
        title = pr.get("title", "")
        if not title.startswith(PREFIX):
            raise ValueError("unexpected job namespace PR")
        rid = title[len(PREFIX):]
        path = request_path(rid)
        receipt, _ = load(api, result_path(rid))
        if receipt:
            if receipt.get("status") in TERMINAL:
                continue
            if receipt.get("status") == "running":
                expiry = receipt.get("claim_expires_at")
                if expiry and datetime.fromisoformat(expiry.replace("Z", "+00:00")) <= now:
                    return {"status": "blocked_expired_claim", "request_id": rid,
                            "pr_number": pr["number"], "reason": "prior effects require independent reconciliation; never auto-retry"}
            continue
        opened = pr.get("created_at")
        if not opened:
            raise ValueError("transport lacks creation timestamp")
        if now - datetime.fromisoformat(opened.replace("Z", "+00:00")) < DELIVERY_TIMEOUT:
            continue
        branch = "campaign-job/" + rid.lower()
        head = pr.get("head", {})
        base_ref = pr.get("base", {})
        if (pr.get("state") != "open" or pr.get("draft") is not True
                or head.get("ref") != branch or base_ref.get("ref") != "main"
                or (head.get("repo") or {}).get("full_name") != api.repo
                or (base_ref.get("repo") or {}).get("full_name") != api.repo):
            raise ValueError("untrusted stale job transport; inspect manually")
        if find_transport(api, rid)["number"] != pr["number"]:
            raise ValueError("ambiguous stale job transport")
        snapshot = api.head("main")
        req, req_sha = load(api, path, snapshot)
        receipt, _ = load(api, result_path(rid), snapshot)
        if receipt is not None:
            # A worker won the claim race. Leave the request untouched.
            continue
        if (not req or req.get("schema_version") != 1 or req.get("request_id") != rid
                or req.get("advances_gameplay") is not False
                or req.get("mode") not in {"scheduled", "manual", "smoke"}):
            raise ValueError("invalid stale request")
        lane = req.get("lane")
        if lane == "smoke":
            return {"status": "blocked_smoke_delivery", "request_id": rid, "pr_number": pr["number"]}
        if lane not in LANES or req.get("mode") == "smoke" or req.get("definition_path") != definition(lane):
            raise ValueError("invalid stale job lane or definition")
        marker_path = f"{ROOT}/transport/{rid}.json"
        marker, _ = load(api, marker_path, head["sha"])
        if marker != {"schema_version": 1, "request_id": rid, "request_sha": req_sha, "request_path": path}:
            raise ValueError("stale transport marker mismatch")
        comparison = api.call("GET", "compare/" + snapshot + "..." + head["sha"])
        if [f["filename"] for f in comparison.get("files", [])] != [marker_path]:
            raise ValueError("unexpected stale transport changes")
        pinned_cfg, _ = load(api, f"{ROOT}/config.json", snapshot)
        if pinned_cfg != cfg:
            raise ValueError("configuration changed during delivery recovery")
        pins_ok = api.get_file(definition(lane), snapshot)["sha"] == req.get("definition_sha")
        if cfg.get("instance_registry"):
            registry, registry_pin = load(api, cfg["instance_registry"], snapshot)
            route = instance_route(registry, cfg["campaign_id"], lane, lambda p: load(api, p, snapshot))
            route["registry_blob"] = registry_pin
            pins_ok = pins_ok and req.get("instance_route") == route
        retry = ("JOB-MANUAL-DELIVERY-RETRY-" + hashlib.sha256(rid.encode()).hexdigest()[:24].upper()
                 if req.get("retry_of") is None and pins_ok and cfg["jobs"][lane]["enabled"]
                 and activated(api, cfg) else None)
        # Terminal fence is not a worker completion receipt. The only automatic
        # retry is a fresh transport for a request that never acquired a claim.
        result = {"schema_version": 1, "request_id": rid, "lane": lane, "mode": req["mode"],
                  "pr_number": pr["number"], "request_sha": req_sha, "status": "blocked",
                  "verified": False, "advances_gameplay": False, "completed_at": now.isoformat(),
                  "delivery_status": "unclaimed_timeout", "source_commit": snapshot,
                  "summary": "Delivery timed out without a durable worker claim; no specialist execution certified.",
                  "blocker": "No central claim or result after two hours. Underlying delivery cause unknown.",
                  "next_trigger": retry or "Inspect delivery or changed pins; explicit resume only.",
                  "retry_request_id": retry, "phase_commits": {}, "commands": [],
                  "owner_refs": [], "changed_owner_paths": []}
        files = {result_path(rid): dumps(result)}
        if retry:
            cmd_path = f"{ROOT}/commands/{retry}.json"
            command_doc = {"schema_version": 1, "id": retry, "lane": lane,
                           "retry_of": rid, "advances_gameplay": False}
            old_cmd, _ = load(api, cmd_path, snapshot)
            if old_cmd is not None and old_cmd != command_doc:
                raise ValueError("delivery retry command collision")
            files[cmd_path] = dumps(command_doc)
        # Expected main head, non-forced update: a concurrent claim or config
        # change wins or fails this write. Never overwrite it from stale reads.
        commit = api.write("main", snapshot, files, f"Fence unclaimed campaign delivery {rid}")
        actual, _ = load(api, result_path(rid), commit)
        if actual != result:
            raise ValueError("delivery fence readback mismatch")
        if retry and load(api, cmd_path, commit)[0] != command_doc:
            raise ValueError("delivery retry command readback mismatch")
        # PR closure itself can wake the Work subscriber. Never close the
        # fenced original immediately before opening a replacement: a close
        # wake may consume the worker's attention before the new PR exists.
        # The durable terminal receipt is the fence, not PR state.
        recovery = {"request_id": rid, "pr_number": pr["number"], "fence_commit": commit,
                    "retry_request_id": retry, "transport_cleanup": "deferred_until_idle"}
        if retry:
            outcome = queue(api, cfg, lane, retry, "manual", rid, now)
            outcome["delivery_recovery"] = recovery
            return outcome
        return {"status": "blocked_delivery_timeout", **recovery}
    return None

def cleanup_idle_delivery_fence(api):
    """Close at most one fenced PR, only on an otherwise idle dispatch pass.
    No replacement or unrelated new PR is opened in the same invocation.
    """
    rows = list(all_open_jobs(api))
    candidates = []
    for pr in rows:
        title = pr.get("title", "")
        if not title.startswith(PREFIX):
            raise ValueError("unexpected job namespace PR")
        rid = title[len(PREFIX):]
        receipt, _ = load(api, result_path(rid))
        if not receipt or receipt.get("status") not in TERMINAL:
            return None
        if receipt.get("delivery_status") == "unclaimed_timeout":
            candidates.append((pr, rid, receipt))
    for pr, rid, receipt in candidates:
        req, req_sha = load(api, request_path(rid))
        head = pr.get("head", {})
        base_ref = pr.get("base", {})
        if (not req or req.get("request_id") != rid or receipt.get("request_id") != rid
                or receipt.get("status") != "blocked" or receipt.get("verified") is not False
                or receipt.get("pr_number") != pr["number"] or receipt.get("request_sha") != req_sha
                or pr.get("draft") is not True or head.get("ref") != "campaign-job/" + rid.lower()
                or base_ref.get("ref") != "main"
                or (head.get("repo") or {}).get("full_name") != api.repo
                or (base_ref.get("repo") or {}).get("full_name") != api.repo):
            raise ValueError("cannot safely retire unverified delivery fence")
        retry = receipt.get("retry_request_id")
        if retry:
            next_result, _ = load(api, result_path(retry))
            if not next_result or next_result.get("status") not in TERMINAL:
                continue
        marker, _ = load(api, f"{ROOT}/transport/{rid}.json", head["sha"])
        if marker != {"schema_version":1, "request_id":rid, "request_sha":req_sha,
                      "request_path":request_path(rid)}:
            raise ValueError("cannot retire mismatched marker")
        api.call("PATCH", f"pulls/{pr['number']}", {"state":"closed",
                 "body":"Unclaimed delivery was fenced on main; cleanup on an idle dispatcher pass. Never merge or reopen. "
                        + f"Result: {result_path(rid)}. Retry: {retry or 'explicit review required'}."})
        return {"status":"idle_delivery_cleanup","request_id":rid,"pr_number":pr["number"]}
    return None

def dispatch(api, event_name, event, now):
    cfg, _ = config(api)
    # Stop before creating even a manual command, repairing delivery or closing PRs.
    if not cfg["production_enabled"]:
        return {"status": "repository_dispatch_paused"}
    if event_name == "workflow_dispatch":
        inputs = event.get("inputs", {})
        lane = inputs.get("lane")
        rid = cfg["activation_receipt"] if lane == "smoke" else "JOB-MANUAL-" + str(lane).upper() + "-" + os.environ["GITHUB_RUN_ID"]
        value = {"schema_version": 1, "id": rid, "lane": lane, "advances_gameplay": False}
        if inputs.get("retry_of"):
            value["retry_of"] = inputs["retry_of"]
        lane, retry = command(value, rid, cfg)
        # Persist a manual command so transient busy/gated dispatch can resume on the scheduler.
        stable_create(api, f"{ROOT}/commands/{rid}.json", value, f"Register manual campaign job {rid}")
        recovery = delivery_watchdog(api, cfg, now)
        return recovery or queue(api, cfg, lane, rid, "smoke" if lane == "smoke" else "manual", retry, now)
    recovery = delivery_watchdog(api, cfg, now)
    if recovery:
        return recovery
    # Process a pending manual/smoke command before daily work. A durable command remains until a terminal result.
    for rid, value in pending_commands(api):
        lane, retry = command(value, rid, cfg)
        if lane != "smoke" and (not activated(api, cfg) or not cfg["jobs"][lane]["enabled"]):
            continue
        outcome = queue(api, cfg, lane, rid, "smoke" if lane == "smoke" else "manual", retry, now)
        if outcome["status"] != "terminal":
            return outcome
    if event_name != "schedule":
        return {"status": "no_pending_command"}
    if not activated(api, cfg):
        return {"status": "awaiting_verified_smoke_or_paused"}
    smoke, _ = load(api, result_path(cfg["activation_receipt"]))
    completed = datetime.fromisoformat(smoke["completed_at"].replace("Z", "+00:00"))
    # First activation does not silently backfill slots before the successful smoke.
    for lane, rid in due_ids(cfg, now, completed):
        receipt, _ = load(api, result_path(rid))
        if receipt and receipt.get("status") in TERMINAL:
            continue
        return queue(api, cfg, lane, rid, "scheduled", now=now)
    return cleanup_idle_delivery_fence(api) or {"status": "no_due_job"}

def main():
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    try:
        if os.environ.get("GITHUB_REPOSITORY") != REPO or os.environ.get("GITHUB_REF") != "refs/heads/main":
            raise ValueError("dispatcher must run on trusted repository main")
        event_name = os.environ["GITHUB_EVENT_NAME"]
        if event_name not in {"schedule", "workflow_dispatch", "push"}:
            raise ValueError("unapproved event")
        api = API(REPO, os.environ["GITHUB_TOKEN"])
        event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
        outcome = dispatch(api, event_name, event, datetime.now(timezone.utc))
        REPORT.write_text(dumps(outcome))
        print(dumps(outcome))
        if outcome["status"].startswith("blocked"):
            return 1
        return 0
    except Exception as exc:
        # Do not include secrets or response bodies in error output.
        message = f"HTTP {exc.code}" if isinstance(exc, urllib.error.HTTPError) else str(exc)[:500]
        outcome = {"status": "blocked", "reason": message}
        REPORT.write_text(dumps(outcome))
        print(dumps(outcome))
        return 1

if __name__ == "__main__":
    raise SystemExit(main())
