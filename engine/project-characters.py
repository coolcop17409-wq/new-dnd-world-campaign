"""Deterministic candidate character rows from exact atomic runtime operations.

Never writes live owners. Existing legacy schema/replay validates candidates.
Unsupported owner effects are explicitly returned for source-adjudicated projection.
"""
from __future__ import annotations
import argparse, importlib.util, json, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from automation import build_dashboard as dash, sync_validate
CHAR="data/characters/events.csv"
PROFILE=json.loads((ROOT/"campaigns/valenthia/profile.json").read_text(encoding="utf-8"))
NAMES=PROFILE["character_names"]
spec=importlib.util.spec_from_file_location("owner_bridge",ROOT/"engine/owner-bridge.py")
bridge=importlib.util.module_from_spec(spec);spec.loader.exec_module(bridge)
def req(x,m):
    if not x:raise ValueError(m)
def target(op):
    p=op["path"]
    if p[0]=="actors" and len(p)>=3 and p[1] in NAMES:
        owner=NAMES[p[1]]
        if p[2:]==["purse_cp"]:return owner,"currency","purse_cp"
        if p[2:]==["hp","current"]:return owner,"stat","HP"
        if p[2:]==["hp","max"]:return owner,"stat","MAX HP"
        if len(p)==5 and p[2]=="resources" and p[4]=="current":return owner,"resource",p[3]
    if len(p)==2 and p[0]=="supplies" and p[1] in PROFILE["supplies"]:
        supply=PROFILE["supplies"][p[1]]
        return NAMES[supply["actor_id"]],"inventory",supply["item"]
    if len(p)==2 and p[0]=="domain_facts" and op["after"].get("kind")=="character_inventory":
        value=op["after"]["value"]
        if value.get("sheet_owner") in NAMES:
            return NAMES[value["sheet_owner"]],"inventory",value["item"]
    return None
def counter(payload,owner,kind,name):
    person=next(p for p in payload["party"] if p["name"]==owner)
    if kind=="currency":return person["purse_cp"]
    if kind=="stat":return float(person[{"HP":"hp","MAX HP":"max_hp"}[name]])
    if kind=="resource":
        matches=[r for r in person["resources"] if r["name"]==name]
        req(len(matches)==1,"Resource not in exact legacy sheet")
        return float(matches[0]["current"])
    rows=[r for r in payload["inventory"][owner] if r["item"]==name]
    if not rows:return None
    req(len(rows)==1 and rows[0].get("quantity_display")!="Unlimited (not tracked)","Ambiguous/untracked inventory")
    return float(rows[0]["qty"])
def payload():
    p={"party":[dash.character(g,n,g+"-character.csv",g+"-inventory.csv") for g,n in NAMES.items()],"inventory":{n:dash.inventory(g,g+"-inventory.csv") for g,n in NAMES.items()}}
    dash.apply_character_events(p)
    return p
def build(entries,raw,expected_blob,initial):
    req(bridge.blob(raw)==expected_blob,"Owner blob stale")
    _,old=bridge.parse(raw);existing={r["event_id"]:r for r in old}
    legs=[];unhandled=[];seen={};accepted=[]
    for e in entries:
        tx=e["runtime_v2"];ids={x["event_id"] for x in e["events"] if x["accepted"] is True}
        accepted.extend(ids)
        for i,o in enumerate(tx["operations"],1):
            if o["owner_path"]!=CHAR:continue
            req(o["event_id"] in ids,"Unlinked typed operation")
            mapped=target(o)
            if not mapped:
                unhandled.append({"request_id":e["request_id"],"event_id":o["event_id"],"operation":i,"reason":"Requires existing source-specific owner projection"});continue
            owner,kind,name=mapped
            before=o["before"];after=o["after"]
            if o["path"][0]=="domain_facts":
                before=after["before"].get("quantity") if isinstance(after["before"],dict) else None
                after=after["value"]["quantity"]
            if type(after) is not int or after<0 or (before is not None and (type(before) is not int or before<0)):
                unhandled.append({"event_id":o["event_id"],"operation":i,"reason":"Nonintegral or unresolved source quantity"});continue
            key=(owner,kind,name)
            rid=o["event_id"]+"-V2-CHAR-"+str(i)
            evidence="Exact runtime "+e["request_id"]+" operation "+str(i)+"; accepted "+o["event_id"]+"; "+o["basis"]
            row=dict(event_id=rid,campaign_day=str(tx["clock"]["day"]),owner=owner,record_type=kind,target=name,delta="",absolute_value=str(after),evidence=evidence,status="posted")
            if before is None and kind=="inventory":
                value=o["after"]["value"];req(after>0,"Inventory creation needs positive actual quantity")
                row["record_type"]="inventory_create";row["evidence"]=json.dumps({"source_event":o["event_id"],"holder":value["holder"],"detail":evidence+"; title: "+value["title"]},ensure_ascii=False)
            if rid in existing:
                req(existing[rid]==row,"Conflicting already-posted runtime leg")
                # A posted leg is not replayed; current consumer value already includes it.
                continue
            current=seen[key] if key in seen else counter(initial,*key)
            req(current==before,"Legacy owner before mismatch for "+str(key)+": "+str(current)+" vs "+str(before))
            seen[key]=after
            legs.append(dict(id=rid,owner_path=CHAR,source_event=o["event_id"],status="candidate_not_posted",validation_basis="Exact typed operation and before comparison",row=row))
        for d in tx["owner_dispositions"]:
            if d["owner_path"]==CHAR and d["kind"]=="projection_from_head":
                unhandled.append({"request_id":e["request_id"],"event_id":d["event_id"],"reason":"Explicit owner projection disposition: "+d["reason"]})
    result=bridge.candidate_batch({CHAR:(raw,expected_blob)} if legs else {},legs,accepted) if legs else {}
    return {"legs":legs,"unhandled":unhandled,"candidate":result.get(CHAR),"status":"candidate_only"}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("entries",nargs="+",type=Path);a=p.parse_args()
    raw=(ROOT/CHAR).read_bytes();result=build([json.loads(x.read_text()) for x in a.entries],raw,bridge.blob(raw),payload())
    candidate=result.pop("candidate")
    if candidate:result["candidate_metadata"]={k:v for k,v in candidate.items() if k!="bytes"}
    print(json.dumps(result,indent=2,ensure_ascii=False))
if __name__=="__main__":main()
