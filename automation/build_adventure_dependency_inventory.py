"""Inventory draft shared dependencies; never grant readiness or initialize play.

Only explicit original-source links and library navigation receive a nonoperational
classification. Other links outside the reusable document set remain review holds.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import posixpath
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LIB = 'content/adventure-templates'
REPOSITORY = 'coolcop17409-wq/new-dnd-world-campaign'
LINK = re.compile(r'\[([^\]\n]*)\]\(([^\s)]+)\)')


def pin(root: Path, path: str) -> dict:
    data = (root / path).read_bytes()
    digest = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
    return {'path': path, 'blob': digest}


def target_path(source: str, target: str) -> str | None:
    parsed = urlsplit(target)
    if parsed.scheme:
        prefix = '/' + REPOSITORY + '/blob/'
        if parsed.netloc != 'github.com' or not parsed.path.startswith(prefix):
            return None
        remainder = parsed.path[len(prefix):]
        if '/' not in remainder:
            return None
        return unquote(remainder.split('/', 1)[1])
    path = unquote(parsed.path)
    return posixpath.normpath(posixpath.join(posixpath.dirname(source), path)) if path else source


def is_library_guide(path: str) -> bool:
    # Some city fieldbooks use README.md as their actual adventure document.
    return path.endswith('/README.md') and not path.startswith(LIB + '/city-v1/packets/')


def is_shared_document(path: str) -> bool:
    return (path.startswith(LIB + '/') or path == 'content/adventure-patterns.md') and path.endswith('.md') and not is_library_guide(path) and '/curation-report' not in path


def draft(root: Path, row: dict) -> dict:
    primary = row['source']['path']
    pending = [primary]
    seen = set()
    sources = []
    references = []
    unresolved = []
    keys = set()
    while pending:
        path = pending.pop()
        if path in seen:
            continue
        seen.add(path)
        if path != primary:
            sources.append({**pin(root, path), 'role': 'support'})
        for line in (root / path).read_text(encoding='utf-8').splitlines():
            for match in LINK.finditer(line):
                label, target = match.groups()
                key = (path, target)
                if key in keys:
                    continue
                keys.add(key)
                resolved = target_path(path, target)
                # These literal labels identify original-source provenance in the
                # curated editions. Do not classify story clues called provenance.
                if label.startswith('Pinned original') or line.startswith('Editorial provenance:'):
                    references.append({'from': path, 'target': target, 'kind': 'provenance', 'basis': 'Explicit original-source citation; retained as editorial evidence, not mutable campaign authority.'})
                elif resolved and resolved.startswith(LIB + '/') and (is_library_guide(resolved) or '/curation-report' in resolved):
                    references.append({'from': path, 'target': target, 'kind': 'external_reference', 'basis': 'Library selection/navigation guidance; no scenario actor, mechanic or initial condition is imported.'})
                elif resolved == path:
                    continue
                elif resolved and is_shared_document(resolved) and (root / resolved).is_file():
                    pending.append(resolved)
                else:
                    unresolved.append({'from': path, 'target': target, 'reason': 'Operational role or reusable replacement must be reviewed; not silently classified as provenance.'})
    # Keep the app's local navigation alternative tied to the shared fieldbook.
    navigation = {}
    if row['id'] == 'city-harrowdelve-v1':
        book = LIB + '/city-v1/packets/harrowdelve/independent.md'
        if book not in seen:
            raise ValueError('Missing shared Harrowdelve fieldbook')
        text = (root / book).read_text(encoding='utf-8')
        guide = re.search(r'^## Finding a bridge guide\n\n([^\n]+)', text, re.M)
        if not guide:
            raise ValueError('Missing independent bridge guide')
        navigation['localSupport'] = guide[1]
        sources.append({**pin(root, 'content/city-maps/harrowdelve.json'), 'role': 'geography'})
    return {
        **navigation,
        'schema_version': 2,
        'template_id': row['id'],
        'version': '1.1.0',
        'status': 'draft_dependency_review',
        'root': pin(root, primary),
        'shared_dependencies': sorted(sources, key=lambda r: r['path']),
        'package_dependencies': [],
        'reference_reviews': sorted(references, key=lambda r: (r['from'], r['target'])),
        'unresolved_operational_links': sorted(unresolved, key=lambda r: (r['from'], r['target'])),
        'review_required': [
            'Review semantic independence, non-link references, initial actors/factions, geography, rules, and funding.',
            'Create and review explicit initial definitions and campaign eligibility before adoption.',
            'Apply QDF and scoped readiness gates; source integrity is not an adventure quality score.'
        ],
        'review': {'status': 'pending', 'basis': 'Read-only link inventory and exact source pins; no readiness or campaign adoption approved.'},
        'note': 'Recursive local document inventory only. Remaining references are explicit holds. Selection does not introduce, accept, resolve or advance any adventure.'
    }


def build(root=ROOT):
    catalogue = json.loads((root / LIB / 'index.json').read_text())['templates']
    documents = {}
    for row in catalogue:
        # Continental packages are independently curated with their source maps.
        if row['source']['path'].startswith(LIB + '/continental-v1/'):
            continue
        destination = LIB + '/packages/' + row['id'] + '.dependencies.json'
        if row['id'] == 'city-gorvath-v1':
            destination = LIB + '/city-v1/gorvath.dependencies.json'
        documents[destination] = draft(root, row)
    return documents


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Write explicitly held draft manifests; never marks adoption_ready.')
    args = parser.parse_args()
    documents = build()
    if args.write:
        for path, document in documents.items():
            target = ROOT / path
            if target.exists() and json.loads(target.read_text()).get('status') == 'adoption_ready':
                raise ValueError('Refusing to replace reviewed package: ' + path)
        for path, document in documents.items():
            target = ROOT / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(json.dumps(document, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(json.dumps({'draft_packages': len(documents), 'ready_packages_created': 0,
                      'unresolved_reference_occurrences': sum(len(d['unresolved_operational_links']) for d in documents.values()),
                      'written': args.write}))


if __name__ == '__main__':
    main()
