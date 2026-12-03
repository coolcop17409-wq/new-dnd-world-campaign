"""Synthetic world-time and immutable recovery regressions. No campaign rolls."""
import copy
import unittest
from unittest.mock import patch

from automation import npc_scheme_review as clock
from automation.play_handoff import validate
from automation.recovery_chunks import chunk_content
from automation.recovery_batch import build
from automation.recovery_journal import digest


def table():
    return {
        "distant": {"scheme_id": "distant", "next_check": "D406T12:00", "wake_on": "dispatch", "last_review": "opening"},
        "witness": {"scheme_id": "witness", "next_check": "signal", "wake_on": "arrival", "last_review": "opening"},
    }


def chunk(through="D407T17:00"):
    return dict(schema_version=1, request_id="PLAY-REC-D407-FIXTURE-001", mode="accepted_play",
                base_commit="a" * 40, source_checkpoint="D405-1100-START",
                destination_checkpoint="D407-1700-PAUSE", source_evidence="Synthetic time skip",
                pending_action="Await next choice", depends_on=[],
                events=[dict(event_id="FIXTURE-1", accepted=True, evidence="Synthetic deterministic action",
                             before="open", after="acted", owner_paths=["data/npcs/events.csv"])],
                npc_review=dict(through=through, signals=[], checks=[]))


def acted(at="D406T12:00", next_check="signal"):
    return dict(scheme="distant", at=at, previous="opening", outcome="acted",
                basis="Existing papers and local authority made the action possible.",
                event_id="FIXTURE-1", next_check=next_check)


class SchemeReviewTests(unittest.TestCase):
    def test_roster_and_real_world_clocks_do_not_filter_schedule(self):
        self.assertEqual(clock.due(table(), "D406T11:59"), [])
        self.assertEqual(clock.due(table(), "D406T12:00"), ["distant"])
        self.assertEqual(clock.due(table(), "D405T11:00", ["arrival"]), ["witness"])
        self.assertEqual(clock.due(table(), "D420T00:00"), ["distant"])
        self.assertGreater(len(clock.load_schemes()), 0)

    def test_writer_rejects_missing_and_false_quiet_cross_day_review(self):
        draft = chunk()
        with patch.object(clock, "load_schemes", side_effect=table):
            with self.assertRaisesRegex(ValueError, "Outstanding scheme"):
                chunk_content(draft)
            del draft["npc_review"]
            with self.assertRaisesRegex(ValueError, "crossed a campaign day"):
                chunk_content(draft)

    def test_same_day_crossing_and_same_minute_tactical_turn(self):
        draft = chunk()
        del draft["npc_review"]
        draft.update(source_checkpoint="D406-1159-START", destination_checkpoint="D406-1200-PAUSE")
        with patch.object(clock, "load_schemes", side_effect=table):
            with self.assertRaisesRegex(ValueError, "outstanding"):
                chunk_content(draft)
        draft["source_checkpoint"] = "D406-1200-START"
        with patch.object(clock, "load_schemes", side_effect=AssertionError("No read needed")):
            chunk_content(draft)

    def test_long_skip_requires_successors_and_genuine_choice_stops_time(self):
        draft = chunk()
        draft["npc_review"]["checks"] = [acted(next_check="D407T09:00")]
        with self.assertRaisesRegex(ValueError, "Outstanding"):
            clock.verify_draft(table(), draft)
        second = dict(scheme="distant", at="D407T09:00", previous=draft["request_id"] + "/1",
                      outcome="blocked", basis="Reply needs a return journey.", next_check="signal")
        draft["npc_review"]["checks"].append(second)
        clock.verify_draft(table(), draft)
        second["outcome"] = "choice"
        with self.assertRaisesRegex(ValueError, "passed player choice"):
            clock.verify_draft(table(), draft)
        draft["npc_review"]["through"] = "D407T09:00"
        draft["destination_checkpoint"] = "D407-0900-CHOICE"
        clock.verify_draft(table(), draft)

    def test_pending_and_synced_receipts_replay_once(self):
        draft = chunk()
        draft["npc_review"]["checks"] = [acted()]
        state = table()
        clock.apply_checks(state, [draft])
        posted = copy.deepcopy(state)
        clock.apply_checks(posted, [draft])
        self.assertEqual(state, posted)
        self.assertEqual(clock.due(state, "D410T00:00"), [])
        wrong = chunk()
        wrong["npc_review"]["checks"] = [dict(acted(), previous="wrong/3")]
        with self.assertRaisesRegex(ValueError, "forked"):
            clock.apply_checks(table(), [wrong])

    def test_altered_signal_and_unsupported_outcome_are_rejected(self):
        draft = chunk()
        draft["npc_review"]["checks"] = [acted()]
        with self.assertRaisesRegex(ValueError, "signal"):
            clock.verify_draft(table(), draft, ["arrival"])
        draft["npc_review"]["checks"][0]["event_id"] = "UNPLAYED"
        with self.assertRaisesRegex(ValueError, "accepted event"):
            clock.verify_draft(table(), draft)

    def test_external_save_missing_a_check_reaches_repair_without_losing_play(self):
        draft = chunk()
        del draft["npc_review"]
        request = build({"schema_version": 1, "entries": [draft]}, "PLAY-SYNC-FIXTURE", "b" * 40, [])
        self.assertEqual(request["npc_review_gaps"][0]["request_id"], draft["request_id"])
        self.assertEqual(request["events"], draft["events"])

    def test_reused_owner_event_and_updated_trigger_do_not_create_a_second_action(self):
        draft = chunk()
        original = "data/estate/operational-checkpoint.csv#D404-BT-SUITE-SURVEY"
        check = dict(acted(), outcome="reused", source=original, wake_on=["survey-report"])
        del check["event_id"]
        draft["npc_review"]["checks"] = [check]
        state = table()
        clock.verify_draft(state, draft)
        self.assertEqual(clock.due(state, "D408T10:00", ["survey-report"]), ["distant"])
        self.assertEqual(clock.due(state, "D408T10:00", ["dispatch"]), [])
        check["source"] = "data/estate/operational-checkpoint.csv#NO-SUCH-FIXTURE"
        with self.assertRaisesRegex(ValueError, "Missing original"):
            clock.verify_draft(table(), draft)

    def test_public_owner_and_private_checks_survive_transport(self):
        draft = chunk()
        draft["npc_review"]["checks"] = [acted()]
        self.assertEqual(validate(draft), [])
        journal = {"schema_version": 1, "entries": [draft]}
        request = build(journal, "PLAY-SYNC-FIXTURE", "b" * 40, [])
        self.assertEqual(request["npc_reviews"][draft["request_id"]], draft["npc_review"])
        self.assertEqual(request["recovery_entries"][draft["request_id"]], digest(draft))
