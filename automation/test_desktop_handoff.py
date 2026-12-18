"""Guard the archived Valenthia campaign against accidental writer reactivation."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class HandoffTests(unittest.TestCase):
    def test_no_repository_campaign_writer(self):
        activation = json.loads((ROOT / 'engine/activation.json').read_bytes())
        self.assertIs(activation['new_event_writes_on_main'], False)
        self.assertEqual(activation['play_authority'], 'desktop')
        cfg = json.loads((ROOT / 'automation/jobs/config.json').read_bytes())
        registry = json.loads((ROOT / cfg['instance_registry']).read_bytes())
        self.assertIs(cfg['production_enabled'], False)
        self.assertIs(registry['instances'][cfg['campaign_id']]['production_enabled'], False)
        self.assertEqual(set(cfg['jobs']), {'atlas', 'estates', 'quests', 'shops', 'maintenance'})

    def test_workflows_do_not_dispatch_or_publish_campaign_work(self):
        for path in (ROOT / '.github/workflows').glob('*.y*ml'):
            with self.subTest(workflow=path.name):
                text = path.read_text(encoding='utf8')
                self.assertNotRegex(text, r'(?m)^\s*(?:contents|pull-requests):\s*write\b')
                for retired in ('CAMPAIGN_APP_PRIVATE_KEY', 'publish_generated.py',
                                '-m automation.campaign_jobs', '-m automation.auto_sync_submit',
                                '-m automation.recovery_chunk_bridge', 'sync-repair/collect.py'):
                    self.assertNotIn(retired, text)
