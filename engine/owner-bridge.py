"""Candidate owner-journal bridge. No network, live write, or gameplay generation.

This deliberately does not guess postings from prose. A validated typed transition
supplies exact accepted event IDs and exact row legs. Existing owning validators
still determine whether a candidate can be posted. The caller must preserve the
original recovery entry and its source evidence independently.
"""
from __future__ import annotations
import csv, io, hashlib, json

JOURNALS = {
    "data/characters/events.csv": "event_id",
    "data/estate/events.csv": "event_id",
    "data/estate/blackthorn-operations-events.csv": "Event ID",
    "trackers/csv/magic-shops/events.csv": "Event ID",
    "data/npcs/events.csv": "event_id",
    "prep/dm-only/npcs/events.csv": "event_id",
}
def require(value, message):
    if not value:
        raise ValueError(message)
def blob(raw):
    return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
def parse(raw):
    reader=csv.DictReader(io.StringIO(raw.decode("utf-8-sig"),newline=""),strict=True)
    rows=list(reader)
    header=reader.fieldnames
    require(header and len(set(header))==len(header),"Invalid header")
    require(all(None not in r and all(v is not None for v in r.values()) for r in rows),"Malformed CSV")
    return header,rows
def append_candidate(path, raw, expected_blob, legs, accepted_ids):
    require(path in JOURNALS,"Unapproved journal owner")
    require(blob(raw)==expected_blob,"Stale owner blob")
    require(len(set(accepted_ids))==len(accepted_ids) and all(isinstance(x,str) and x for x in accepted_ids),"Invalid accepted IDs")
    key=JOURNALS[path]
    header,rows=parse(raw)
    require(key in header,"Wrong stable journal identity")
    seen={}
    for row in rows:
        require(row[key] and row[key] not in seen,"Existing missing/duplicate journal ID")
        seen[row[key]]=row
    output=[]
    for leg in legs:
        row=leg["row"]
        require(leg["owner_path"]==path and leg["source_event"] in accepted_ids,"Unlinked or wrong-owner leg")
        require(leg.get("status")=="candidate_not_posted" and leg.get("validation_basis"),"No validated candidate evidence")
        require(set(row)==set(header) and all(isinstance(v,str) for v in row.values()),"Row does not match exact owner schema")
        rid=row[key]
        require(rid and rid==leg["id"],"Leg identity mismatch")
        if rid in seen:
            require(seen[rid]==row,"Stable ID reused with different row")
            continue
        seen[rid]=row
        output.append(row)
    if not output:
        return raw,0
    # Preserve every byte of the original journal, including its line endings.
    lineend="\r\n" if b"\r\n" in raw else "\n"
    stream=io.StringIO(newline="")
    writer=csv.DictWriter(stream,fieldnames=header,lineterminator=lineend)
    writer.writerows(output)
    prefix=raw if raw.endswith(b"\n") else raw+lineend.encode()
    candidate=prefix+stream.getvalue().encode("utf-8")
    _,final=parse(candidate)
    require(final[:len(rows)]==rows and len(final)==len(rows)+len(output),"Journal roundtrip lost records")
    return candidate,len(output)

def candidate_batch(sources, legs, accepted_ids):
    """All-or-nothing validation/assembly, no files written."""
    groups={}
    for leg in legs:
        groups.setdefault(leg["owner_path"],[]).append(leg)
    require(set(groups)==set(sources),"Exact candidate owner coverage required")
    result={}
    for path,group in groups.items():
        raw,sha=sources[path]
        data,count=append_candidate(path,raw,sha,group,accepted_ids)
        result[path]={"bytes":data,"added":count,"old_blob":sha,"new_blob":blob(data)}
    return result
