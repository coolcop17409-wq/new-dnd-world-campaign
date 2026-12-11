"""Draft dependency inventory must retain holds and resolve document cycles."""
import json
import tempfile
import unittest
from pathlib import Path

from automation.build_adventure_dependency_inventory import draft

class DependencyInventoryTest(unittest.TestCase):
    def test_recursive_support_is_pinned_once_without_readiness(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); base=root/'content/adventure-templates/example';base.mkdir(parents=True)
            (base/'a.md').write_text('# A\n[Support](b.md)\n')
            (base/'b.md').write_text('# B\n[Back](a.md)\n[More](c.md)\n')
            (base/'c.md').write_text('# C\n')
            result=draft(root,{'id':'example','source':{'path':'content/adventure-templates/example/a.md'}})
            self.assertEqual([r['path'].split('/')[-1] for r in result['shared_dependencies']],['b.md','c.md'])
            self.assertEqual(result['status'],'draft_dependency_review')
            self.assertTrue(result['review_required'])
            self.assertEqual(result['review']['status'],'pending')

    def test_story_evidence_named_provenance_is_not_exempt(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);p=root/'content/adventure-templates/example/a.md';p.parent.mkdir(parents=True)
            p.write_text('# A\n[provenance and strategy](../../../prep/dm-only/actual-campaign.md)\n[Pinned original owner](https://github.com/example/repo/blob/old/a.md)\n')
            result=draft(root,{'id':'example','source':{'path':'content/adventure-templates/example/a.md'}})
            self.assertEqual(len(result['unresolved_operational_links']),1)
            self.assertIn('actual-campaign',result['unresolved_operational_links'][0]['target'])
            self.assertEqual(result['reference_reviews'][0]['kind'],'provenance')

    def test_all_catalogue_entries_have_manifests(self):
        from automation.shared_adventure_packages import verify
        self.assertEqual(verify()['templates_without_package'],[])

if __name__=='__main__':unittest.main()
