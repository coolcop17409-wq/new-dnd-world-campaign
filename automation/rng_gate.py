"""Structural dice-receipt gate; cannot authenticate external ChatGPT execution."""
import hashlib
import json
import re
from pathlib import Path

HISTORICAL_TRANSCRIPTS = Path(__file__).resolve().parent / 'recovery/historical-dice-transcripts.json'

def validate_historical_transcript(entry, path, raw, seen_batches):
    """Recognize a reviewed accepted original, never manufacture a raw receipt.

    This finite compatibility list records historical play, not RNG execution
    attestation. New live rolls still require the ordinary typed receipt below.
    """
    rows = json.loads(HISTORICAL_TRANSCRIPTS.read_text())
    matching = [r for r in rows if r['request_id'] == entry.get('request_id')]
    if not matching:
        return False
    if len(matching) != 1:
        raise ValueError('Duplicate historical dice transcript')
    row = matching[0]
    data = raw.encode('utf-8')
    blob = hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()
    original = json.loads(raw)
    if (path != row['path'] or blob != row['blob'] or
            row['evidence_kind'] != 'accepted_historical_transcript' or
            row['execution_authenticated'] is not False or
            original.get('source_evidence') != row['source_evidence'] or
            original.get('rng_evidence') != row['rng_evidence'] or
            entry.get('source_evidence') != row['source_evidence'] or
            entry.get('rng_evidence') != row['rng_evidence']):
        raise ValueError('Historical dice transcript differs from pinned accepted evidence')
    evidence = row['rng_evidence']
    receipts = evidence.get('receipts', evidence.get('batches', evidence.get('batch_ids', [])))
    batches = [r['batch_id'] if isinstance(r, dict) else r for r in receipts]
    if evidence.get('status') != 'rolled' or not batches or batches != row['batch_ids']:
        raise ValueError('Historical dice transcript has missing batch coverage')
    text = row['source_evidence'] + evidence.get('faces_and_results', '')
    pending = set()
    for batch in batches:
        if (not isinstance(batch, str) or not re.fullmatch('[0-9a-f]{32}', batch)
                or batch not in text or batch in seen_batches or batch in pending):
            raise ValueError('Missing, invalid or repeated historical RNG batch ID')
        pending.add(batch)
    seen_batches.update(pending)
    return True

VOID_IDS = frozenset(("PLAY-REC-D308-PERYTON-R1-R2-DEFENSIVE-COUNTERATTACK-001","PLAY-REC-D308-PERYTON-R3-DEFENSIVE-DIVES-CIRREN-STABLE-001","PLAY-REC-D308-PERYTON-R4-DOUBLE-SNEAK-V-STABILIZED-001","PLAY-REC-D308-V-PERYTON-DEFENSIVE-PLAN-INITIATIVE-PENDING-001","PLAY-REC-D308-V-PSYCHIC-READY-RNG-CORRECTION-001"))

def reject_void(entry):
    if entry.get("request_id") in VOID_IDS:
        raise ValueError("Voided D308 fabricated-roll recovery: audit only")

def validate_rng(entry, path, raw, policy, seen_batches):
    reject_void(entry)
    if policy.get("version") != 1:
        raise ValueError("Unsupported RNG gate version")
    if validate_historical_transcript(entry, path, raw, seen_batches):
        return
    blob = raw.encode("utf-8")
    sha = hashlib.sha1(("blob "+str(len(blob))+"\0").encode()+blob).hexdigest()
    if path in policy.get("legacy_blobs", {}):
        if policy["legacy_blobs"][path] != sha:
            raise ValueError("Historical recovery blob differs from pinned original")
        return
    evidence = entry.get("rng_evidence")
    if not isinstance(evidence, dict):
        raise ValueError("Missing RNG evidence declaration")
    if evidence.get("status") == "no_rolls":
        if not isinstance(evidence.get("reason"), str) or not evidence["reason"].strip() or evidence.get("receipts"):
            raise ValueError("Invalid no-roll declaration")
        return
    receipts = evidence.get("receipts")
    if evidence.get("status") != "rolled" or not isinstance(receipts,list) or not receipts:
        raise ValueError("Missing raw RNG receipt")
    for receipt in receipts:
        if not isinstance(receipt,dict) or receipt.get("schema_version")!=1 or receipt.get("generator")!="python.secrets.randbelow":
            raise ValueError("Invalid RNG generator declaration")
        batch=receipt.get("batch_id")
        if not isinstance(batch,str) or not re.fullmatch("[0-9a-f]{32}",batch) or batch in seen_batches:
            raise ValueError("Missing, invalid or repeated RNG batch ID")
        seen_batches.add(batch)
        rolls=receipt.get("rolls")
        if not isinstance(rolls,list) or not rolls:
            raise ValueError("Empty RNG receipt")
        ids=set()
        for roll in rolls:
            if not isinstance(roll,dict):
                raise ValueError("Invalid roll")
            rid,sides,faces=roll.get("id"),roll.get("sides"),roll.get("faces")
            if not isinstance(rid,str) or not rid.strip() or rid in ids or type(sides) is not int or sides<2:
                raise ValueError("Invalid roll identity/die")
            if not isinstance(faces,list) or not faces or any(type(face) is not int or not 1<=face<=sides for face in faces):
                raise ValueError("Invalid raw die face")
            ids.add(rid)
