"""Structural checks for reconciled continental drafts, never readiness certification."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
LIB = Path('content/adventure-templates/continental-v1')


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def pin_matches(source):
    data = (ROOT / source['path']).read_bytes()
    return hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest() == source['blob']


def validate_plan(plan):
    """Check actual geometry rather than trusting stored validation booleans."""
    def require(condition, message):
        if not condition:
            raise ValueError(message)

    width, height, unit = plan['width'], plan['height'], plan['cell_feet']
    require(all(isinstance(x, int) and x > 0 for x in (width, height, unit)), 'Invalid map dimensions')
    grid = plan['grid']
    require(len(grid) == height and all(len(row) == width for row in grid), 'Grid dimensions disagree')
    zones = {zone['id']: zone for zone in plan['zones']}
    require(len(zones) == len(plan['zones']) and zones, 'Duplicate or empty zones')
    occupied = set()
    for name, z in zones.items():
        require(len(name) == 1 and all(isinstance(z[k], int) for k in ('x', 'y', 'w', 'h')), 'Invalid zone')
        require(0 <= z['x'] and 0 <= z['y'] and z['w'] > 0 and z['h'] > 0
                and z['x'] + z['w'] <= width and z['y'] + z['h'] <= height, 'Zone out of bounds')
        cells = {(x, y) for x in range(z['x'], z['x'] + z['w']) for y in range(z['y'], z['y'] + z['h'])}
        require(not occupied.intersection(cells), 'Overlapping zones')
        require(all(grid[y][x] == name for x, y in cells), 'Zone and grid disagree')
        occupied.update(cells)
    require(plan['entry'] in zones and plan['exit'] in zones, 'Unknown entry or exit')
    graph = {name: set() for name in zones}

    def inside(name, point):
        z = zones[name]
        return z['x'] <= point[0] < z['x'] + z['w'] and z['y'] <= point[1] < z['y'] + z['h']

    seen = set()
    for edge in plan['connectors']:
        start, end, path = edge['from'], edge['to'], edge['path']
        require(start in zones and end in zones and start != end, 'Unknown connector endpoint')
        key = tuple(sorted((start, end)))
        require(key not in seen, 'Duplicate connector')
        seen.add(key)
        require(len(path) >= 2 and all(len(p) == 2 and all(isinstance(v, int) for v in p) for p in path), 'Invalid connector path')
        require(inside(start, path[0]) and inside(end, path[-1]), 'Path misses endpoint zone')
        require(all(0 <= x < width and 0 <= y < height and grid[y][x] != '#' for x, y in path), 'Blocked or out-of-bounds connector')
        require(all(abs(a[0] - b[0]) + abs(a[1] - b[1]) == 1 for a, b in zip(path, path[1:])), 'Nonadjacent connector cells')
        require(edge['feet'] == (len(path) - 1) * unit, 'Connector distance disagrees')
        graph[start].add(end)
        graph[end].add(start)
    reached, pending = set(), [plan['entry']]
    while pending:
        node = pending.pop()
        if node in reached:
            continue
        reached.add(node)
        pending.extend(graph[node] - reached)
    require(reached == set(zones), 'Unreachable zone or exit')
    return len(zones), len(plan['connectors'])


class ContinentalPackagesTest(unittest.TestCase):
    def test_catalogue_preserves_prior_ids_and_drafts(self):
        integration = read(LIB / 'integration.json')
        rows = read(Path('content/adventure-templates/index.json'))['templates']
        ids = [r['id'] for r in rows]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(integration['prior_catalogue_ids']), 114)
        self.assertTrue(set(integration['prior_catalogue_ids']).issubset(ids))
        self.assertEqual(len(integration['added_template_ids']), 12)
        for identifier in integration['added_template_ids']:
            row = next(r for r in rows if r['id'] == identifier)
            self.assertTrue(pin_matches(row['source']), identifier)
            package = read(Path(row['package']))
            self.assertEqual(package['template_id'], identifier)
            self.assertEqual(package['status'], 'draft_dependency_review')
            self.assertEqual(package['review']['status'], 'pending')
            self.assertTrue(package['review_required'])
        self.assertFalse((ROOT / LIB / 'kestrel.md').exists())
        self.assertEqual(integration['kestrel_template_id'], 'regional-or-vy-w-v1')
        western = (ROOT / LIB / 'orath-western-program.md').read_text()
        self.assertIn('(../regional-v1/kestrel.md)', western)

    def test_all_twelve_maps_have_actual_connected_geometry(self):
        plans = sorted((ROOT / LIB / 'maps').glob('*.json'))
        self.assertEqual(len(plans), 12)
        result = [validate_plan(json.loads(p.read_text())) for p in plans]
        self.assertEqual(sum(z for z, _ in result), 97)
        self.assertEqual(sum(c for _, c in result), 123)

    def test_geometry_rejects_broken_routes_and_false_receipts(self):
        original = read(LIB / 'maps/orath-western-program.json')
        broken = copy.deepcopy(original)
        broken['connectors'][0]['path'][1] = [0, 0]
        with self.assertRaises(ValueError):
            validate_plan(broken)
        broken = copy.deepcopy(original)
        broken['connectors'] = []
        # The imported "graph_all_reachable": true flag must not mask missing paths.
        self.assertTrue(broken['validation']['graph_all_reachable'])
        with self.assertRaises(ValueError):
            validate_plan(broken)
        broken = copy.deepcopy(original)
        broken['zones'][1]['x'] = broken['zones'][0]['x']
        with self.assertRaises(ValueError):
            validate_plan(broken)

    def test_city_interfaces_resolve_shared_owners_without_enrollment(self):
        rows = read(Path('content/adventure-templates/index.json'))['templates']
        catalogue = {row['id']: row for row in rows}
        track_ids = {row['track_id'] for row in rows if row['id'].startswith('continental-')}
        interfaces = read(LIB / 'city-interfaces.json')['interfaces']
        self.assertEqual(len(interfaces), 34)
        self.assertEqual(len({row['city_template_id'] for row in interfaces}), 34)
        for row in interfaces:
            self.assertEqual(row['eligibility'], 'conditional_only')
            self.assertEqual(row['city_source']['path'], catalogue[row['city_template_id']]['source']['path'])
            self.assertTrue(pin_matches(row['city_source']), row['id'])
            self.assertTrue(set(row['track_ids']).issubset(track_ids))
            self.assertTrue(row['track_ids'] and row['city_to_track'] and row['track_to_city'])

    def test_outcomes_remain_evidence_gated_and_idempotent(self):
        edges = read(LIB / 'outcome-interfaces.json')['edges']
        self.assertEqual({row['id'] for row in edges}, {f'E{i:02}' for i in range(1, 25)})
        self.assertEqual(len(edges), 24)
        for row in edges:
            self.assertEqual(row['status'], 'dormant_until_actual_evidence')
            self.assertIn('actual_origin_event', row['requires'])
            self.assertIn('same_named_asset_actor_or_route', row['requires'])
            self.assertIn('separate_information_route', row['requires'])
            self.assertEqual(row['idempotence_key'], 'origin_event_id + edge_id + target_instance_asset_id')
            self.assertTrue(row['trigger'] and row['effect'] and row['guard'])


if __name__ == '__main__':
    unittest.main()
