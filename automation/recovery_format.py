"""Lossless, blob-bound views of malformed historical recovery envelopes.

Original bytes never change. Only reviewed serialization repairs are allowed.
This module cannot recover absent dice receipts or authenticate tool execution.
"""
from __future__ import annotations
import copy
import hashlib
import json
import re
from pathlib import Path

REGISTRY = Path(__file__).resolve().parent / 'recovery/historical-format-repairs.json'


def blob_sha(raw):
    data = raw.encode('utf-8')
    return hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()


def object_digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()


def normalized_view(path, raw, repairs=None):
    """Return exact original, or a provenance-bearing, strictly bounded view."""
    original = json.loads(raw)
    rows = json.loads(REGISTRY.read_text()) if repairs is None else repairs
    matching = [r for r in rows if r['request_id'] == original.get('request_id')]
    if not matching:
        return original
    result = copy.deepcopy(original)
    for row in matching:
        if path != row['path'] or blob_sha(raw) != row['blob']:
            raise ValueError('Historical format repair source blob/path changed')
        kind = row['kind']
        if kind == 'creation_parent':
            if (result.get('base_commit') != row['original'] or
                    not re.fullmatch('[0-9a-f]{40}', row['parent']) or
                    not re.fullmatch('[0-9a-f]{40}', row['creation_commit'])):
                raise ValueError('Invalid historical provenance repair')
            result['base_commit'] = row['parent']
        elif kind == 'event_fields':
            for patch in row['patches']:
                field = patch['field']
                event = result['events'][patch['event']]
                source = original
                for part in patch['source']:
                    source = source[part]
                if (field not in ('before', 'after') or field in event or
                        not isinstance(source, str) or not patch['value'] or
                        patch['value'] not in source):
                    raise ValueError('Historical field repair must quote original evidence into a missing field')
                event[field] = patch['value']
        elif kind == 'rng_shape':
            evidence = result['rng_evidence']
            if evidence.get('status') not in ('rolled', 'executed'):
                raise ValueError('Invalid historical rolled declaration')
            evidence['status'] = 'rolled'
            if 'receipts' not in evidence:
                # One historical receipt was embedded directly in rng_evidence.
                if set(evidence) != {'status', 'generator', 'batch_id', 'rolls'}:
                    raise ValueError('Cannot reconstruct missing raw RNG receipts')
                evidence = {'status': 'rolled', 'receipts': [{k: v for k, v in evidence.items() if k != 'status'}]}
                result['rng_evidence'] = evidence
            if not isinstance(evidence['receipts'], list) or not evidence['receipts']:
                raise ValueError('Cannot reconstruct missing raw RNG receipts')
            for receipt in evidence['receipts']:
                if (not isinstance(receipt, dict) or receipt.get('generator') != 'python.secrets.randbelow'
                        or not isinstance(receipt.get('rolls'), list)):
                    raise ValueError('Cannot infer missing RNG generator or raw rolls')
                if 'schema_version' in receipt and receipt['schema_version'] != 1:
                    raise ValueError('Unsupported historical RNG schema')
                receipt['schema_version'] = 1
                rolls = []
                for roll in receipt['rolls']:
                    if isinstance(roll, dict):
                        rolls.append(roll)
                    elif (isinstance(roll, list) and len(roll) in (3, 4)
                          and isinstance(roll[0], str) and type(roll[1]) is int
                          and isinstance(roll[2], list)):
                        item = dict(id=roll[0], sides=roll[1], faces=roll[2])
                        if len(roll) == 4:
                            item['original_annotation'] = roll[3]
                        rolls.append(item)
                    else:
                        raise ValueError('Cannot infer die sizes or faces from incomplete historical RNG')
                receipt['rolls'] = rolls
        else:
            raise ValueError('Unsupported historical format repair')
    result['recovery_provenance'] = {
        'path': path, 'original_blob': blob_sha(raw), 'original_digest': object_digest(original),
        'format_repairs_digest': object_digest(matching),
        'scope': 'serialization only; no external RNG execution authentication',
    }
    return result
