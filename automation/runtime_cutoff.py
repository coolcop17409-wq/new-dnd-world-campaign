"""Read-only exact manual-reconciliation anchor for new runtime sync dependencies."""
import hashlib,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PATH="engine/legacy-cutoff.json"
def req(value,message):
    if not value:raise ValueError(message)
def blob(raw):
    return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
def verify_anchor(anchor,reader):
    req(anchor.get("schema_version")==1 and all(re.fullmatch("[0-9a-f]{40}",str(anchor.get(k,""))) for k in ("verified_commit","receipt_blob","index_blob","boundary_blob","original_blob")),"Malformed cutoff anchor")
    fixed={"receipt_path":"automation/handoffs/play-sync/results/PLAY-D325-462-ACCEPTED-RECONCILIATION-001.json","index_path":"archive/continuity/accepted-d325-d462/index.json","boundary_path":"archive/continuity/accepted-d325-d462/boundary.json"}
    for k,v in fixed.items():req(anchor.get(k)==v,"Unexpected cutoff evidence path")
    req(re.fullmatch(r"automation/recovery/chunks/D[0-9]+/PLAY-REC-[A-Z0-9-]+\.json",str(anchor.get("original_path",""))),"Invalid original cutoff path")
    parts={}
    for name in ("receipt","index","boundary","original"):
        raw=reader(anchor[name+"_path"])
        req(isinstance(raw,bytes) and blob(raw)==anchor[name+"_blob"],"Cutoff evidence changed: "+name)
        parts[name]=json.loads(raw)
    r,i,b,o=(parts[k] for k in ("receipt","index","boundary","original"))
    req(r["status"]=="complete" and r["owners_verified"] is True and r["checkpoint_verified"] is True,"Cutoff not independently completed")
    req(r["request_id"]==anchor["request_id"]==b["request_id"] and r["verified_commit"]==anchor["verified_commit"],"Cutoff receipt identity mismatch")
    req(r["destination_checkpoint"]==i["destination_checkpoint"]==b["destination_checkpoint"]==o["destination_checkpoint"]==anchor["checkpoint"],"Cutoff checkpoint mismatch")
    req(r["boundary_blob"]==anchor["boundary_blob"] and r["source_index_blob"]==anchor["index_blob"],"Cutoff receipt pin mismatch")
    req(b["last_recovery_id"]==o["request_id"]==anchor["last_recovery_id"] and b["records"][-1]["path"]==anchor["original_path"],"Cutoff predecessor mismatch")
    req(i["records"][-1]["source"]==anchor["original_path"] and i["records"][-1]["source_blob"]==anchor["original_blob"],"Cutoff original pin mismatch")
    req(set(r["verified_event_ids"])=={x["event_id"] for x in i["records"]},"Cutoff event coverage mismatch")
    return anchor
def load_local(root=ROOT):
    return verify_anchor(json.loads((root/PATH).read_bytes()),lambda p:(root/p).read_bytes())
