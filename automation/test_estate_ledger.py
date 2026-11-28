#!/usr/bin/env python3
"""Synthetic rule checks for the estate event ledger; no campaign data is changed."""
import csv
from decimal import Decimal
import importlib.util
import io
import json
import tempfile
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
SCRIPT = Path(__file__).with_name("estate_ledger.py")
SPEC = importlib.util.spec_from_file_location("estate_ledger", SCRIPT)
ledger = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ledger)
RULES_SPEC = importlib.util.spec_from_file_location("blackthorn_rules", Path(__file__).with_name("blackthorn_rules.py"))
blackthorn_rules = importlib.util.module_from_spec(RULES_SPEC)
RULES_SPEC.loader.exec_module(blackthorn_rules)
DASHBOARD_SPEC = importlib.util.spec_from_file_location("build_dashboard", Path(__file__).with_name("build_dashboard.py"))
dashboard = importlib.util.module_from_spec(DASHBOARD_SPEC)
DASHBOARD_SPEC.loader.exec_module(dashboard)
SHOP_REVIEW_SPEC = importlib.util.spec_from_file_location("magic_shop_review_queue", Path(__file__).with_name("magic_shop_review_queue.py"))
magic_shop_review = importlib.util.module_from_spec(SHOP_REVIEW_SPEC)
SHOP_REVIEW_SPEC.loader.exec_module(magic_shop_review)
TAX_SPEC = importlib.util.spec_from_file_location("blackthorn_tax", Path(__file__).with_name("blackthorn_tax.py"))
blackthorn_tax = importlib.util.module_from_spec(TAX_SPEC)
TAX_SPEC.loader.exec_module(blackthorn_tax)
OPERATIONS_SPEC = importlib.util.spec_from_file_location("blackthorn_operations", Path(__file__).with_name("blackthorn_operations.py"))
blackthorn_operations = importlib.util.module_from_spec(OPERATIONS_SPEC)
OPERATIONS_SPEC.loader.exec_module(blackthorn_operations)
ACCRUAL_SPEC = importlib.util.spec_from_file_location("routine_accruals", Path(__file__).with_name("routine_accruals.py"))
routine_accruals = importlib.util.module_from_spec(ACCRUAL_SPEC)
ACCRUAL_SPEC.loader.exec_module(routine_accruals)

FIELDS = [
    "event_id", "estate", "effective_day", "event_type", "category",
    "reference_id", "liability_id", "receivable_id", "amount_gp",
    "cash_delta_gp", "liability_delta_gp", "receivable_delta_gp",
    "income_delta_gp", "expense_delta_gp", "inventory_id", "quantity_delta",
    "inventory_cost_delta_gp", "shipment_id", "accepted_quantity",
    "prerequisite_ref", "counterparty", "description", "evidence",
    "source_file", "source_row", "status", "reserved_quantity_delta",
    "in_transit_quantity_delta", "in_transit_cost_delta_gp", "inventory_verification_status",
]

class RetrospectiveCorrectionGuards(unittest.TestCase):
    def test_signed_reversal_needs_exact_resolved_manifest(self):
        row={"event_id":"CORRECT-1","event_type":"retcon_adjustment","reference_id":"AUTH-1",
             "estate":"Test","effective_day":"244","income_delta_gp":"-24","evidence":"Explicit correction"}
        self.assertFalse(ledger.authorized_retcon(row,{}))
        self.assertTrue(ledger.authorized_retcon(row,{"CORRECT-1":dict(row)}))
        for key,value in [("income_delta_gp","-240"),("estate","Other"),("effective_day","245"),("reference_id","OTHER")]:
            altered={**row,key:value}
            self.assertFalse(ledger.authorized_retcon(altered,{"CORRECT-1":dict(row)}))
        self.assertFalse(ledger.authorized_retcon({**row,"event_type":"ordinary_sale"},{"CORRECT-1":row}))

class EstateLedgerScenarioTests(unittest.TestCase):
    def write_csv(self, path, fields, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()
            writer.writerows(data)

    def test_partial_payment_delayed_sale_failed_work_tax_due_and_transfer(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "data" / "estate"
            prop = root / "trackers" / "csv" / "property"
            reports = root / "reports"
            (data / "snapshot-meta.json").parent.mkdir(parents=True, exist_ok=True)
            (data / "snapshot-meta.json").write_text(
                json.dumps({"snapshot_day": 10, "captured_date": "fixture"}),
                encoding="utf-8",
            )
            self.write_csv(prop / "test-schedule.csv",
                ["Task ID", "Actual day", "Result", "Actual evidence"],
                [{"Task ID": "READY-1", "Actual day": "10", "Result": "Pass",
                  "Actual evidence": "fixture readiness evidence"}])
            self.write_csv(data / "opening-balances.csv",
                ["estate", "opening_cash_gp"],
                [{"estate": "Test", "opening_cash_gp": "100"},
                 {"estate": "Partner", "opening_cash_gp": "20"}])
            self.write_csv(data / "opening-liabilities.csv",
                ["liability_id", "estate", "description", "opening_amount_gp", "as_of_day", "evidence"],
                [{"liability_id": "L0", "estate": "Test", "opening_amount_gp": "10", "as_of_day": "10"}])
            self.write_csv(data / "opening-receivables.csv",
                ["receivable_id", "estate", "customer", "opening_amount_gp", "as_of_day", "evidence"],
                [{"receivable_id": "R0", "estate": "Test", "opening_amount_gp": "20", "as_of_day": "10"}])
            self.write_csv(data / "opening-inventory.csv",
                ["inventory_id", "estate", "item", "opening_quantity", "opening_reserved_quantity", "opening_transit_quantity", "opening_cost_gp", "opening_transit_cost_gp", "as_of_day", "verification_status", "evidence"],
                [{"inventory_id": "grain", "estate": "Test", "item": "Grain", "opening_quantity": "5", "opening_reserved_quantity": "2", "opening_cost_gp": "50", "as_of_day": "10", "verification_status": "verified"},
                 {"inventory_id": "timber", "estate": "Test", "item": "Timber", "opening_quantity": "4", "opening_cost_gp": "20", "as_of_day": "10", "verification_status": "provisional"}])
            events = []
            def event(event_id, estate, day, **values):
                row = {name: "" for name in FIELDS}
                row.update({"event_id": event_id, "estate": estate, "effective_day": str(day), "status": "posted"})
                row.update(values)
                if row["status"] == "posted":
                    row["evidence"] = row.get("evidence") or "fixture evidence"
                events.append(row)
            event("accrue", "Test", 11, event_type="service_complete", liability_id="L1",
                  liability_delta_gp="5", expense_delta_gp="5")
            event("partial-pay", "Test", 12, event_type="bill_payment", liability_id="L0",
                  liability_delta_gp="-3", cash_delta_gp="-3")
            event("accepted-sale", "Test", 11, event_type="sale_accepted", reference_id="SHIP-1",
                  prerequisite_ref="READY-1",
                  receivable_id="R1", receivable_delta_gp="30", income_delta_gp="30",
                  expense_delta_gp="20", inventory_id="grain", quantity_delta="-2",
                  inventory_cost_delta_gp="-20", shipment_id="SHIP-1", accepted_quantity="2", reserved_quantity_delta="-2")
            event("collect", "Test", 12, event_type="receivable_collection", receivable_id="R1",
                  receivable_delta_gp="-10", cash_delta_gp="10")
            event("dispatch", "Test", 13, event_type="shipment_dispatch", inventory_id="grain", quantity_delta="-1",
                  prerequisite_ref="READY-1",
                  inventory_cost_delta_gp="-10", in_transit_quantity_delta="1", in_transit_cost_delta_gp="10", shipment_id="SHIP-2")
            event("delivery", "Test", 14, event_type="shipment_arrival", inventory_id="grain", quantity_delta="1",
                  inventory_cost_delta_gp="10", in_transit_quantity_delta="-1", in_transit_cost_delta_gp="-10", shipment_id="SHIP-2")
            event("failed-work", "Test", 11, event_type="service_failed", status="failed")
            event("tax-calendar-only", "Test", 11, event_type="tax_due", status="scheduled")
            event("transfer-out", "Test", 12, event_type="estate_transfer", reference_id="XFER-1", cash_delta_gp="-7")
            event("transfer-in", "Partner", 12, event_type="estate_transfer", reference_id="XFER-1", cash_delta_gp="7")
            self.write_csv(data / "events.csv", FIELDS, events)
            for filename, cash, liabilities in [("test.csv", "100", "10"), ("partner.csv", "20", "0")]:
                self.write_csv(prop / filename, ["label", "value"], [
                    {"label": "cash", "value": cash},
                    {"label": "available", "value": str(float(cash) - float(liabilities))},
                    {"label": "liabilities", "value": liabilities},
                ])
            old = (ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT, ledger.ESTATES)
            ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT = root, data, prop, reports / "ledger.json"
            ledger.ESTATES = {
                "Test": {"overview": "test.csv", "cash": ["cash"], "available": ["available"], "liabilities": ["liabilities"]},
                "Partner": {"overview": "partner.csv", "cash": ["cash"], "available": ["available"], "liabilities": ["liabilities"]},
            }
            try:
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 0)
                report = json.loads((reports / "ledger.json").read_text(encoding="utf-8"))
                # An opening-day late posting is not part of the imported snapshot.
                (data / "snapshot-meta.json").write_text(json.dumps({
                    "snapshot_day": 10, "baseline_event_ids": [], "captured_date": "fixture"}))
                self.write_csv(data / "operational-checkpoint.csv",
                    ["record_id", "record_type", "day", "status", "source_and_limits"],
                    [{"record_id": "LIVE-READY", "record_type": "Prerequisite", "day": "10",
                      "status": "Complete", "source_and_limits": "actual full service gates verified"}])
                event("late-opening-day-service", "Test", 10, event_type="service_acceptance",
                      cash_delta_gp="1", income_delta_gp="1", prerequisite_ref="LIVE-READY")
                self.write_csv(data / "events.csv", FIELDS, events)
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 0)
                late = json.loads((reports / "ledger.json").read_text())
                self.assertEqual(late["estates"]["Test"]["snapshot_cash_gp"], "100.00")
                self.assertEqual(late["estates"]["Test"]["cash_gp"], "101.00")
                self.write_csv(data / "operational-checkpoint.csv",
                    ["record_id", "record_type", "day", "status", "source_and_limits"],
                    [{"record_id": "LIVE-READY", "record_type": "Prerequisite", "day": "10",
                      "status": "waiting", "source_and_limits": "inspection pending"}])
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 1)
                events.pop()
                (data / "operational-checkpoint.csv").unlink()
                (data / "snapshot-meta.json").write_text(json.dumps({"snapshot_day": 10, "captured_date": "fixture"}))
                event("income-no-prerequisite", "Test", 15, event_type="service_income",
                      income_delta_gp="1", evidence="fixture actual income")
                self.write_csv(data / "events.csv", FIELDS, events)
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 1)
                gate_report = json.loads((reports / "ledger.json").read_text(encoding="utf-8"))
                self.assertTrue(any("requires prerequisite_ref" in finding for finding in gate_report["findings"]))
                event("provisional-release", "Test", 15, event_type="shipment_dispatch",
                      prerequisite_ref="READY-1", inventory_id="timber", quantity_delta="-1",
                      inventory_cost_delta_gp="-5", shipment_id="SHIP-PROVISIONAL",
                      in_transit_quantity_delta="1", in_transit_cost_delta_gp="5")
                self.write_csv(data / "events.csv", FIELDS, events)
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 1)
                blocked_report = json.loads((reports / "ledger.json").read_text(encoding="utf-8"))
            finally:
                ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT, ledger.ESTATES = old
            self.assertEqual(report["status"], "PASS")
            self.assertEqual(report["estates"]["Test"]["projected_cash_gp"], "100.00")
            self.assertEqual(report["estates"]["Test"]["projected_liabilities_gp"], "12.00")
            self.assertEqual(report["estates"]["Test"]["projected_receivables_gp"], "40.00")
            self.assertEqual(report["estates"]["Test"]["actual_income_after_snapshot_gp"], "30.00")
            self.assertEqual(report["estates"]["Test"]["actual_expense_after_snapshot_gp"], "25.00")
            self.assertEqual(report["estates"]["Test"]["inventory_items"]["grain"]["book_quantity"], "3.0000")
            self.assertEqual(report["estates"]["Test"]["inventory_items"]["grain"]["reserved_quantity"], "0.0000")
            self.assertEqual(report["estates"]["Test"]["inventory_items"]["grain"]["verification_status"], "verified")
            self.assertEqual(report["estates"]["Test"]["inventory_items"]["grain"]["in_transit_quantity"], "0.0000")
            self.assertEqual(report["estates"]["Partner"]["projected_cash_gp"], "27.00")
            self.assertEqual(blocked_report["status"], "CHECK")
            self.assertTrue(any(
                "verify its physical count before dispatch or release" in finding
                for finding in blocked_report["findings"]
            ))

    def test_character_event_overlay_matches_snapshot_plus_confirmed_change(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            events = [
                {"event_id": "fixture-hp", "campaign_day": "231", "owner": "Valenthia",
                 "record_type": "stat", "target": "HP", "delta": "-1", "absolute_value": "",
                 "evidence": "synthetic fixture only", "status": "posted"},
                {"event_id": "fixture-resource", "campaign_day": "231", "owner": "Valenthia",
                 "record_type": "resource", "target": "Psi", "delta": "-1", "absolute_value": "",
                 "evidence": "synthetic fixture only", "status": "posted"},
                {"event_id": "fixture-item", "campaign_day": "231", "owner": "Valenthia",
                 "record_type": "inventory", "target": "Arrows", "delta": "-1", "absolute_value": "",
                 "evidence": "synthetic fixture only", "status": "posted"},
            ]
            self.write_csv(
                root / "data" / "characters" / "events.csv",
                ["event_id", "campaign_day", "owner", "record_type", "target", "delta",
                 "absolute_value", "evidence", "status"],
                events,
            )
            payload = {
                "party": [{"name": "Valenthia", "hp": "48", "max_hp": "48",
                           "resources": [{"name": "Psi", "current": "2", "max": "3"}]}],
                "inventory": {"Valenthia": [
                    {"item": "Arrows", "qty": "10", "quantity_display": "10", "detail": "tracked"}
                ]},
            }
            old_root = dashboard.ROOT
            dashboard.ROOT = root
            try:
                dashboard.apply_character_events(payload)
            finally:
                dashboard.ROOT = old_root
            self.assertEqual(payload["party"][0]["hp"], "47.0")
            self.assertEqual(payload["party"][0]["resources"][0]["current"], "1.0")
            self.assertEqual(payload["inventory"]["Valenthia"][0]["qty"], "9.0")

    def test_closed_day_accruals_are_stable_and_idempotent(self):
        rates_path = Path(__file__).parents[1] / "data" / "estate" / "blackthorn-rates.csv"
        with rates_path.open(encoding="utf-8", newline="") as handle:
            rates = list(csv.DictReader(handle))
        historic = routine_accruals.generate(rates, 182, 230)
        self.assertEqual(historic["status"], "PASS")
        self.assertEqual(historic["totals_gp"]["management_payroll"], "336.00")
        self.assertEqual(historic["totals_gp"]["production_payroll"], "364.80")
        self.assertEqual(historic["totals_gp"]["upkeep"], "85.71")
        one_day = routine_accruals.generate(rates, 230, 231)
        self.assertEqual(one_day["event_count"], 3)
        self.assertEqual(one_day["totals_gp"]["management_payroll"], "7.00")
        self.assertEqual(one_day["totals_gp"]["production_payroll"], "7.60")
        self.assertEqual(one_day["totals_gp"]["upkeep"], "1.79")
        ids = {row["event_id"]: row for row in one_day["events"]}
        repeated = routine_accruals.generate(rates, 230, 231, ids)
        self.assertEqual(repeated["event_count"], 0)
        self.assertEqual(repeated["status"], "PASS")
        self.assertTrue(all(row["cash_delta_gp"] == "" for row in one_day["events"]))

    def test_full_blackthorn_chain_updates_stock_receivable_cash_and_tax(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "data" / "estate"
            prop = root / "trackers" / "csv" / "property"
            reports = root / "reports"
            data.mkdir(parents=True)
            prop.mkdir(parents=True)
            reports.mkdir(parents=True)
            (data / "snapshot-meta.json").write_text(
                json.dumps({"snapshot_day": 231, "captured_date": "fixture"}),
                encoding="utf-8",
            )
            self.write_csv(data / "opening-balances.csv",
                ["estate", "opening_cash_gp"],
                [{"estate": "Blackthorn", "opening_cash_gp": "453.33"}])
            self.write_csv(data / "opening-liabilities.csv",
                ["liability_id", "estate", "description", "opening_amount_gp", "as_of_day", "evidence"],
                [{"liability_id": "OPEN-CARROW", "estate": "Blackthorn", "description": "Carrow", "opening_amount_gp": "73.28", "as_of_day": "230", "evidence": "fixture"},
                 {"liability_id": "OPEN-PAY", "estate": "Blackthorn", "description": "Payroll", "opening_amount_gp": "14.60", "as_of_day": "230", "evidence": "fixture"},
                 {"liability_id": "OPEN-UPKEEP", "estate": "Blackthorn", "description": "Upkeep", "opening_amount_gp": "10.76", "as_of_day": "230", "evidence": "fixture"},
                 {"liability_id": "OPEN-TAX", "estate": "Blackthorn", "description": "Tax", "opening_amount_gp": "72.37", "as_of_day": "230", "evidence": "fixture"}])
            self.write_csv(data / "opening-receivables.csv",
                ["receivable_id", "estate", "customer", "opening_amount_gp", "as_of_day", "evidence"], [])
            self.write_csv(data / "opening-inventory.csv",
                ["inventory_id", "estate", "item", "opening_quantity", "opening_reserved_quantity",
                 "opening_transit_quantity", "opening_cost_gp", "opening_transit_cost_gp",
                 "as_of_day", "verification_status", "evidence"],
                [{"inventory_id": "BT-STOCK-DRESSED-STONE", "estate": "Blackthorn",
                  "item": "Dressed stone", "opening_quantity": "10", "opening_reserved_quantity": "0",
                  "opening_transit_quantity": "0", "opening_cost_gp": "100",
                  "opening_transit_cost_gp": "0", "as_of_day": "231",
                  "verification_status": "provisional", "evidence": "fixture opening inventory"}])
            operation_fields = [
                "Event ID", "Day", "Event type", "Product grade", "Quantity t",
                "Order line ID", "Shipment / transfer ID", "Extra direct gp / labor allocation",
                "Batch ID", "Evidence / inspection", "Status", "Cash received gp", "Receivable ID",
            ]
            operations = [
                {"Event ID": "DISP-1", "Day": "233", "Event type": "Dispatch",
                 "Product grade": "Dressed stone", "Quantity t": "4",
                 "Order line ID": "ORDER-1", "Shipment / transfer ID": "SHIP-1",
                 "Evidence / inspection": "fixture dispatched", "Status": "posted"},
                {"Event ID": "ACC-1", "Day": "234", "Event type": "Accept",
                 "Product grade": "Dressed stone", "Quantity t": "2",
                 "Order line ID": "ORDER-1", "Shipment / transfer ID": "SHIP-1",
                 "Evidence / inspection": "fixture buyer accepted two tonnes",
                 "Status": "posted", "Cash received gp": "10",
                 "Receivable ID": "BT-REC-ORDER-1"},
            ]
            self.write_csv(data / "blackthorn-operations-events.csv", operation_fields, operations)
            self.write_csv(prop / "blackthorn-schedule.csv",
                ["Task / settlement ID", "Planned day", "Actual day", "Result", "Evidence / dependency"],
                [{"Task / settlement ID": "QC-1", "Planned day": "232", "Actual day": "232",
                  "Result": "Pass", "Evidence / dependency": "fixture buyer-grade readiness"}])
            orders = [{"Order line ID": "ORDER-1", "Status": "Confirmed",
                       "Product grade": "Dressed stone", "Price gp/t": "15",
                       "Ordered t": "4", "Readiness task ID": "QC-1"}]
            rates = []
            opening = [{"Grade": "Dressed stone", "Quantity t": "10", "Amount gp": "100"}]
            calculation = blackthorn_operations.replay(
                opening, rates, orders,
                [{"Task / settlement ID": "QC-1", "Actual day": "232",
                  "Result": "Pass", "Evidence / dependency": "fixture"}],
                operations,
            )
            self.assertEqual(calculation["status"], "PASS", calculation["findings"])
            virtual_events, bridge_findings = blackthorn_operations.ledger_events_for_operations(
                operations, calculation["events"], orders
            )
            self.assertEqual(bridge_findings, [])
            event_rows = []
            def make_event(event_id, day, event_type, **values):
                row = {name: "" for name in FIELDS}
                row.update({"event_id": event_id, "estate": "Blackthorn",
                            "effective_day": str(day), "event_type": event_type,
                            "status": "posted", "evidence": "fixture evidence"})
                row.update(values)
                return row
            # Deliberately put the later collection first; the ledger must replay by day.
            event_rows.append(make_event("COLLECT-1", 235, "receivable_collection",
                receivable_id="BT-REC-ORDER-1", receivable_delta_gp="-20",
                cash_delta_gp="20", amount_gp="20"))
            event_rows.append(make_event("VERIFY-1", 232, "inventory_verification",
                inventory_id="BT-STOCK-DRESSED-STONE",
                inventory_verification_status="verified"))
            self.write_csv(data / "events.csv", FIELDS, event_rows)
            self.write_csv(prop / "blackthorn-overview.csv", ["label", "value"], [
                {"label": "cash", "value": "453.33"},
                {"label": "available", "value": "282.32"},
                {"label": "liabilities", "value": "171.01"},
            ])
            (reports / "blackthorn-operations.json").write_text(json.dumps({
                "status": "PASS", "checkpoint_day": 231,
                "staging_event_ids": ["DISP-1", "ACC-1"],
                "ledger_events": virtual_events,
            }), encoding="utf-8")
            old = (ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT, ledger.ESTATES)
            ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT = root, data, prop, reports / "ledger.json"
            ledger.ESTATES = {
                "Blackthorn": {"overview": "blackthorn-overview.csv", "cash": ["cash"],
                               "available": ["available"], "liabilities": ["liabilities"]},
            }
            try:
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 0)
                report = json.loads((reports / "ledger.json").read_text(encoding="utf-8"))
            finally:
                ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT, ledger.ESTATES = old
            blackthorn_periods = [{"period_id": "TAX-59", "start_day": 59,
                                   "end_day": 271, "due_day": 272,
                                   "liability_id": "OPEN-TAX"}]
            tax_config = {"source_opening_day": 182, "source_checkpoint_day": 230,
                          "source_period_id": "TAX-59", "source_taxable_base_gp": "723.70",
                          "source_assessment_gp": "72.37", "tax_rate": "0.10"}
            tax_rows = event_rows + virtual_events
            tax_report = blackthorn_tax.calculate_tax_report(
                tax_rows, rates, blackthorn_periods, tax_config, 271
            )
            period = tax_report["periods"][0]
            event = blackthorn_tax.assessment_event(
                blackthorn_periods[0], Decimal("1.00"), 271, Decimal("72.37")
            )
            self.assertEqual(report["estates"]["Blackthorn"]["projected_cash_gp"], "483.33")
            self.assertEqual(report["estates"]["Blackthorn"]["projected_receivables_gp"], "0.00")
            self.assertEqual(report["estates"]["Blackthorn"]["actual_income_after_snapshot_gp"], "30.00")
            self.assertEqual(report["estates"]["Blackthorn"]["actual_expense_after_snapshot_gp"], "20.00")
            item = report["estates"]["Blackthorn"]["inventory_items"]["BT-STOCK-DRESSED-STONE"]
            self.assertEqual(item["book_quantity"], "6.0000")
            self.assertEqual(item["in_transit_quantity"], "2.0000")
            self.assertEqual(item["verification_status"], "verified")
            self.assertEqual(period["taxable_base_gp"], "733.70")
            self.assertEqual(period["assessment_estimate_gp"], "73.37")
            self.assertEqual(event["liability_delta_gp"], "1.00")
            self.assertEqual(event["reference_id"], "TAX-59")

    def test_ledger_imports_fresh_blackthorn_operation_events_once(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "data" / "estate"
            prop = root / "trackers" / "csv" / "property"
            reports = root / "reports"
            (data / "snapshot-meta.json").parent.mkdir(parents=True, exist_ok=True)
            (data / "snapshot-meta.json").write_text(
                json.dumps({"snapshot_day": 10, "captured_date": "fixture"}),
                encoding="utf-8",
            )
            self.write_csv(data / "opening-balances.csv",
                ["estate", "opening_cash_gp"],
                [{"estate": "Test", "opening_cash_gp": "100"},
                 {"estate": "Partner", "opening_cash_gp": "20"}])
            self.write_csv(data / "opening-liabilities.csv",
                ["liability_id", "estate", "description", "opening_amount_gp", "as_of_day", "evidence"], [])
            self.write_csv(data / "opening-receivables.csv",
                ["receivable_id", "estate", "customer", "opening_amount_gp", "as_of_day", "evidence"], [])
            self.write_csv(data / "opening-inventory.csv",
                ["inventory_id", "estate", "item", "opening_quantity", "opening_reserved_quantity",
                 "opening_transit_quantity", "opening_cost_gp", "opening_transit_cost_gp",
                 "as_of_day", "verification_status", "evidence"], [])
            self.write_csv(data / "events.csv", FIELDS, [])
            self.write_csv(data / "blackthorn-operations-events.csv",
                ["Event ID", "Day", "Event type", "Product grade", "Quantity t",
                 "Order line ID", "Shipment / transfer ID", "Extra direct gp / labor allocation",
                 "Batch ID", "Evidence / inspection", "Status", "Cash received gp", "Receivable ID"],
                [{"Event ID": "OPS-1", "Day": "11", "Event type": "Produce",
                  "Product grade": "New grade", "Quantity t": "1", "Status": "posted"}])
            virtual = {
                "event_id": "BT-OPS-OPS-1", "estate": "Test", "effective_day": "11",
                "event_type": "blackthorn_production", "inventory_id": "new-grade",
                "quantity_delta": "1", "inventory_cost_delta_gp": "2",
                "evidence": "fixture production", "status": "posted",
            }
            reports.mkdir(parents=True)
            (reports / "blackthorn-operations.json").write_text(json.dumps({
                "status": "PASS", "checkpoint_day": 10, "staging_event_ids": ["OPS-1"],
                "ledger_events": [virtual],
            }), encoding="utf-8")
            for filename, cash in [("test.csv", "100"), ("partner.csv", "20")]:
                self.write_csv(prop / filename, ["label", "value"], [
                    {"label": "cash", "value": cash},
                    {"label": "available", "value": cash},
                    {"label": "liabilities", "value": "0"},
                ])
            old = (ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT, ledger.ESTATES)
            ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT = root, data, prop, reports / "ledger.json"
            ledger.ESTATES = {
                "Test": {"overview": "test.csv", "cash": ["cash"], "available": ["available"], "liabilities": ["liabilities"]},
                "Partner": {"overview": "partner.csv", "cash": ["cash"], "available": ["available"], "liabilities": ["liabilities"]},
            }
            try:
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(ledger.main(), 0)
                report = json.loads((reports / "ledger.json").read_text(encoding="utf-8"))
            finally:
                ledger.ROOT, ledger.DATA, ledger.PROPERTY, ledger.REPORT, ledger.ESTATES = old
            self.assertEqual(report["event_count"], 1)
            self.assertEqual(report["estates"]["Test"]["inventory_items"]["new-grade"]["book_quantity"], "1.0000")
            self.assertEqual(report["estates"]["Test"]["inventory_items"]["new-grade"]["on_site_cost_basis_gp"], "2.00")

    def test_blackthorn_operations_map_sale_to_cash_receivable_and_stock_events(self):
        operation = {
            "Event ID": "ACCEPT-1", "Day": "12", "Event type": "Accept",
            "Product grade": "Dressed stone", "Quantity t": "3",
            "Order line ID": "ORDER-1", "Shipment / transfer ID": "SHIP-1",
            "Cash received gp": "10.00", "Receivable ID": "BT-REC-ORDER-1",
            "Evidence / inspection": "buyer accepted three tonnes",
        }
        calculated = [{
            "event_id": "ACCEPT-1", "day": 12, "operation_type": "Accept",
            "product_grade": "Dressed stone", "quantity_t": "3", "order_line_id": "ORDER-1",
            "shipment_id": "SHIP-1", "revenue_gp": "30.00", "cogs_gp": "25.0700",
            "loss_idle_gp": "0", "on_site_delta_t": "0", "on_site_delta_gp": "0",
            "transit_delta_t": "-3", "transit_delta_gp": "-25.0700",
        }]
        orders = [{"Order line ID": "ORDER-1", "Readiness task ID": "QC-1"}]
        events, findings = blackthorn_operations.ledger_events_for_operations(
            [operation], calculated, orders
        )
        self.assertEqual(findings, [])
        event = events[0]
        self.assertEqual(event["income_delta_gp"], "30.00")
        self.assertEqual(event["cash_delta_gp"], "10.00")
        self.assertEqual(event["receivable_delta_gp"], "20.00")
        self.assertEqual(event["receivable_id"], "BT-REC-ORDER-1")
        self.assertEqual(event["expense_delta_gp"], "25.07")
        self.assertEqual(event["in_transit_quantity_delta"], "-3")
        self.assertEqual(event["prerequisite_ref"], "QC-1")
        self.assertEqual(event["inventory_id"], "BT-STOCK-DRESSED-STONE")
        operation["Cash received gp"] = ""
        _, findings = blackthorn_operations.ledger_events_for_operations(
            [operation], calculated, orders
        )
        self.assertTrue(any("must state actual Cash received gp" in finding for finding in findings))

    def test_magic_shop_review_queue_uses_confirmed_day_without_resolving_turnover(self):
        dealers = [
            {"Settlement": "Test Market", "Dealer": "Open seller", "Next due": "20",
             "Last review / turnover": "6", "Status": "Established",
             "Review question · preparation": "Check actual buyer."},
            {"Settlement": "Test Market", "Dealer": "Not due", "Next due": "35",
             "Last review / turnover": "10", "Status": "Established",
             "Review question · preparation": "Check staffing."},
            {"Settlement": "UNASSIGNED-CITY-01", "Dealer": "Package", "Next due": "A+28",
             "Last review / turnover": "", "Status": "Unassigned",
             "Review question · preparation": "Bind only on activation."},
        ]
        no_day = magic_shop_review.review_queue(dealers)
        self.assertIsNone(no_day["due_count"])
        due = magic_shop_review.review_queue(dealers, 22)
        self.assertEqual(due["due_count"], 1)
        self.assertEqual(due["due_reviews"][0]["dealer"], "Open seller")
        self.assertEqual(due["unbound_count"], 1)
        self.assertIn("does not roll", due["note"])

    def test_confirmed_closed_day_apply_is_atomic_and_idempotent(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "data" / "estate"
            reports = root / "reports"
            data.mkdir(parents=True)
            (data / "routine-accrual-meta.json").write_text(
                json.dumps({"last_confirmed_closed_day": 230, "source_opening_day": 182}),
                encoding="utf-8",
            )
            self.write_csv(data / "blackthorn-rates.csv",
                ["type", "cost_family", "rate_gp", "unit", "from_day", "through_day"],
                [{"type": "Payroll", "cost_family": "Management", "rate_gp": "7.00",
                  "unit": "day", "from_day": "1", "through_day": ""},
                 {"type": "Payroll", "cost_family": "Production", "rate_gp": "7.60",
                  "unit": "day", "from_day": "1", "through_day": ""},
                 {"type": "Upkeep", "cost_family": "", "rate_gp": "1.79",
                  "unit": "day", "from_day": "1", "through_day": ""}])
            self.write_csv(data / "events.csv", routine_accruals.EVENT_FIELDS, [])
            old = (routine_accruals.DATA, routine_accruals.REPORT, sys.argv)
            routine_accruals.DATA, routine_accruals.REPORT = data, reports / "preview.json"
            try:
                sys.argv = ["routine_accruals.py", "--closed-through-day", "231", "--apply"]
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(routine_accruals.main(), 0)
                first_report = json.loads((reports / "preview.json").read_text(encoding="utf-8"))
                with (data / "events.csv").open(encoding="utf-8", newline="") as handle:
                    first_events = list(csv.DictReader(handle))
                saved_meta = json.loads((data / "routine-accrual-meta.json").read_text(encoding="utf-8"))
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(routine_accruals.main(), 0)
                second_report = json.loads((reports / "preview.json").read_text(encoding="utf-8"))
                with (data / "events.csv").open(encoding="utf-8", newline="") as handle:
                    second_events = list(csv.DictReader(handle))
            finally:
                routine_accruals.DATA, routine_accruals.REPORT, sys.argv = old
            self.assertEqual(first_report["applied_count"], 3)
            self.assertEqual(len(first_events), 3)
            self.assertEqual(saved_meta["last_confirmed_closed_day"], 231)
            self.assertEqual(second_report["applied_count"], 0)
            self.assertEqual(len(second_events), 3)

    def test_blackthorn_production_dispatch_accept_and_readiness_gate(self):
        opening = [{"Grade": "Dressed stone", "Quantity t": "5.000", "Amount gp": "50.00"}]
        rates = [
            {"Type": "Payroll", "Cost family": "Stone", "Rate gp": "3.50",
             "Unit": "day", "From day": "1", "Through day": ""},
            {"Type": "ProductCost", "Cost family": "Stone", "Product grade": "Dressed stone",
             "Rate gp": "2.50", "Unit": "ton", "From day": "1", "Through day": ""},
        ]
        orders = [{"Order line ID": "ORDER-1", "Status": "Confirmed",
                   "Product grade": "Dressed stone", "Price gp/t": "10.00",
                   "Ordered t": "4.000", "Readiness task ID": "QC-1"}]
        schedule = [{"Task / settlement ID": "QC-1", "Result": "Pass", "Actual day": "10"}]
        operations = [
            {"Event ID": "produce-1", "Day": "10", "Event type": "Produce",
             "Product grade": "Dressed stone", "Quantity t": "2.000",
             "Extra direct gp / labor allocation": "", "Evidence / inspection": "fixture"},
            {"Event ID": "dispatch-1", "Day": "11", "Event type": "Dispatch",
             "Product grade": "Dressed stone", "Quantity t": "3.000",
             "Order line ID": "ORDER-1", "Shipment / transfer ID": "SHIP-1",
             "Evidence / inspection": "fixture"},
            {"Event ID": "accept-1", "Day": "13", "Event type": "Accept",
             "Product grade": "Dressed stone", "Quantity t": "3.000",
             "Order line ID": "ORDER-1", "Shipment / transfer ID": "SHIP-1",
             "Evidence / inspection": "fixture"},
        ]
        result = blackthorn_operations.replay(opening, rates, orders, schedule, operations)
        self.assertEqual(result["status"], "PASS", result["findings"])
        self.assertEqual(result["totals"]["revenue"], "30.00")
        self.assertEqual(result["totals"]["cogs"], "25.07")
        self.assertEqual(result["totals"]["produced_cost"], "8.50")
        self.assertEqual(result["on_site"]["Dressed stone"]["quantity_t"], "4.0000")
        self.assertEqual(result["in_transit"], {})
        blocked = blackthorn_operations.replay(
            opening, rates, orders, [{"Task / settlement ID": "QC-1",
                                      "Result": "Scheduled", "Actual day": "10"}], operations
        )
        self.assertEqual(blocked["status"], "CHECK")
        self.assertTrue(any("readiness task" in finding for finding in blocked["findings"]))

    def test_closed_tax_assessment_apply_is_idempotent(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "data" / "estate"
            prop = root / "trackers" / "csv" / "property"
            reports = root / "reports"
            data.mkdir(parents=True)
            prop.mkdir(parents=True)
            reports.mkdir(parents=True)
            self.write_csv(data / "snapshot-meta.json", ["snapshot_day", "captured_date"], [])
            (data / "snapshot-meta.json").write_text(
                json.dumps({"snapshot_day": 231, "captured_date": "fixture"}),
                encoding="utf-8",
            )
            (data / "routine-accrual-meta.json").write_text(
                json.dumps({"last_confirmed_closed_day": 271, "source_opening_day": 182}),
                encoding="utf-8",
            )
            (data / "blackthorn-tax-config.json").write_text(json.dumps({
                "source_opening_day": 182, "source_checkpoint_day": 230,
                "source_period_id": "TAX-59", "source_taxable_base_gp": "723.70",
                "source_assessment_gp": "72.37",
                "source_liability_id": "OPEN-BLACKTHORN-rolling-tax-unpaid-gp-D230",
                "tax_rate": "0.10",
            }), encoding="utf-8")
            self.write_csv(data / "blackthorn-rates.csv",
                ["type", "cost_family", "rate_gp", "unit", "from_day", "through_day"], [])
            self.write_csv(prop / "blackthorn-schedule.csv",
                ["Task / settlement ID", "Planned day"],
                [{"Task / settlement ID": "TAX-59", "Planned day": "272"}])
            self.write_csv(data / "blackthorn-operations-events.csv", ["Event ID"], [])
            self.write_csv(data / "events.csv", FIELDS, [{
                "event_id": "SALE-1", "estate": "Blackthorn", "effective_day": "231",
                "event_type": "other_actual_income", "income_delta_gp": "1.00",
                "evidence": "fixture earned income", "status": "posted",
            }])
            (reports / "blackthorn-operations.json").write_text(json.dumps({
                "status": "PASS", "checkpoint_day": 231, "staging_event_ids": [],
                "ledger_events": [],
            }), encoding="utf-8")
            old = (blackthorn_tax.ROOT, blackthorn_tax.DATA, blackthorn_tax.PROPERTY,
                   blackthorn_tax.REPORT, sys.argv)
            blackthorn_tax.ROOT, blackthorn_tax.DATA = root, data
            blackthorn_tax.PROPERTY, blackthorn_tax.REPORT = prop, reports / "blackthorn-tax.json"
            sys.argv = ["blackthorn_tax.py", "--closed-through-day", "271", "--apply"]
            try:
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(blackthorn_tax.main(), 0)
                with (data / "events.csv").open(encoding="utf-8", newline="") as handle:
                    first = list(csv.DictReader(handle))
                first_report = json.loads((reports / "blackthorn-tax.json").read_text(encoding="utf-8"))
                with redirect_stdout(io.StringIO()):
                    self.assertEqual(blackthorn_tax.main(), 0)
                with (data / "events.csv").open(encoding="utf-8", newline="") as handle:
                    second = list(csv.DictReader(handle))
                second_report = json.loads((reports / "blackthorn-tax.json").read_text(encoding="utf-8"))
            finally:
                (blackthorn_tax.ROOT, blackthorn_tax.DATA, blackthorn_tax.PROPERTY,
                 blackthorn_tax.REPORT, sys.argv) = old
            self.assertEqual(len(first), 2)
            self.assertEqual(first_report["posted_count"], 1)
            self.assertEqual(first[1]["event_type"], "tax_adjustment")
            self.assertEqual(first[1]["liability_delta_gp"], "0.10")
            self.assertEqual(len(second), 2)
            self.assertEqual(second_report["posted_count"], 0)
            self.assertEqual(second_report["periods"][0]["assessment_delta_gp"], "0.00")

    def test_blackthorn_routine_accrual_and_tax_match_day230_source(self):
        data = Path(__file__).parents[1] / "data" / "estate" / "blackthorn-rates.csv"
        with data.open(encoding="utf-8", newline="") as handle:
            rates = list(csv.DictReader(handle))
        all_payroll = blackthorn_rules.accrue_daily_rates(
            rates, opening_day=182, start_day=183, through_day=230, rate_type="Payroll"
        )
        management = blackthorn_rules.accrue_daily_rates(
            [row for row in rates if row["cost_family"] == "Management"],
            opening_day=182, start_day=183, through_day=230, rate_type="Payroll"
        )
        production = blackthorn_rules.accrue_daily_rates(
            [row for row in rates if row["cost_family"] != "Management"],
            opening_day=182, start_day=183, through_day=230, rate_type="Payroll"
        )
        upkeep = blackthorn_rules.accrue_daily_rates(
            rates, opening_day=182, start_day=183, through_day=230, rate_type="Upkeep"
        )
        self.assertEqual(all_payroll, blackthorn_rules.money("700.80"))
        self.assertEqual(management, blackthorn_rules.money("336.00"))
        self.assertEqual(production, blackthorn_rules.money("364.80"))
        self.assertEqual(upkeep, blackthorn_rules.money("85.71"))
        self.assertEqual(
            blackthorn_rules.accrue_daily_rates(
                rates, opening_day=182, start_day=231, through_day=232, rate_type="Payroll"
            ),
            blackthorn_rules.money("29.20"),
        )
        checkpoint_path = Path(__file__).parents[1] / "data" / "estate" / "blackthorn-tax-checkpoint.csv"
        with checkpoint_path.open(encoding="utf-8", newline="") as handle:
            checkpoint = {row["component"]: row["value_gp"] for row in csv.DictReader(handle)}
        taxable = blackthorn_rules.blackthorn_tax_base(
            taxable_carry=checkpoint["taxable_carry"],
            accepted_revenue=checkpoint["accepted_revenue"],
            cogs=checkpoint["cogs"],
            loss_and_idle=checkpoint["loss_and_idle"],
            management_payroll=checkpoint["management_payroll"],
            upkeep=checkpoint["upkeep"],
            incurred_operating_expenses=checkpoint["incurred_operating_expenses"],
        )
        self.assertEqual(taxable, blackthorn_rules.money(checkpoint["taxable_base"]))
        self.assertEqual(
            blackthorn_rules.blackthorn_tax_assessment(taxable),
            blackthorn_rules.money(checkpoint["tax_assessment"]),
        )
        self.assertEqual(blackthorn_rules.blackthorn_tax_assessment("-10.00"), blackthorn_rules.money("0.00"))

class RetrospectiveSupplementGuards(unittest.TestCase):
    def test_exact_authority_scope_and_duplicate_protection(self):
        row = {"Event ID": "NEW-1", "Day": "210", "Status": "supplement", "Evidence / inspection": "AUTH: new actual pickup", "Quantity t": "2"}
        authority = [{"record_id": "AUTH", "record_type": "Retcon authorization", "status": "RESOLVED"}]
        manifest = [{"authority": "AUTH", "start_day": 200, "end_day": 244, "operation_rows": [dict(row)]}]
        original = [{"Event ID": "OLD-1", "Day": "205"}]
        merged, errors = blackthorn_operations.apply_supplements(original, [row], manifest, authority)
        self.assertFalse(errors)
        self.assertEqual([r["Event ID"] for r in merged], ["OLD-1", "NEW-1"])
        changed = {**row, "Quantity t": "3"}
        self.assertTrue(blackthorn_operations.apply_supplements(original, [changed], manifest, authority)[1])
        self.assertTrue(blackthorn_operations.apply_supplements(original, [row], manifest, [])[1])
        outside = [{**manifest[0], "end_day": 209}]
        self.assertTrue(blackthorn_operations.apply_supplements(original, [row], outside, authority)[1])
        self.assertTrue(blackthorn_operations.apply_supplements([row], [row], manifest, authority)[1])

class SameDayPostingDependencies(unittest.TestCase):
    def row(self, event_id, kind="cash", day="245", after=""):
        return {"event_id": event_id, "event_type": kind, "effective_day": day, "reference_id": after}

    def test_produced_stock_reservation_and_release_are_causal(self):
        rows = [self.row("reserve", "stock_reservation_after_event", after="produce"),
                self.row("release", "stock_reservation_after_event", after="reserve"),
                self.row("produce", "blackthorn_production"), self.row("sell", "gate_sale")]
        self.assertEqual([r["event_id"] for r in ledger.order_ledger_events(rows)],
                         ["produce", "reserve", "release", "sell"])

    def test_opening_advance_can_be_earned_after_saved_retcon(self):
        rows = [self.row("earn", "storage_earned_after_event", day="244", after="advance"),
                self.row("original", day="244"), self.row("advance", "retcon_adjustment", day="244")]
        self.assertEqual([r["event_id"] for r in ledger.order_ledger_events(rows)],
                         ["original", "advance", "earn"])

    def test_prior_tax_reassessment_keeps_original_and_checks_its_account(self):
        assessment = dict(self.row("original", "tax_adjustment"), estate="Miregate", liability_id="tax")
        revision = dict(self.row("revision", "tax_adjustment_before_event", after="original"),
                        estate="Miregate", liability_id="tax")
        self.assertEqual(ledger.order_ledger_events([assessment, revision]), [revision, assessment])
        for bad in [dict(revision, estate="Reedbed"), dict(revision, liability_id="other"),
                    dict(revision, effective_day="1"), dict(revision, reference_id="missing")]:
            with self.assertRaises(ValueError):
                ledger.order_ledger_events([assessment, bad])

    def test_unmodified_history_preserves_legacy_order(self):
        rows = [self.row("late", day="246"), self.row("retcon", "retcon_adjustment"), self.row("normal")]
        self.assertEqual([r["event_id"] for r in ledger.order_ledger_events(rows)], ["normal", "retcon", "late"])

    def test_missing_cross_day_and_cyclic_dependencies_rejected(self):
        cases = [[self.row("a", "stock_reservation_after_event", after="missing")],
                 [self.row("a", "stock_reservation_after_event", after="b"), self.row("b", day="244")],
                 [self.row("a", "stock_reservation_after_event", after="b"), self.row("b", "stock_reservation_after_event", after="a")]]
        for rows in cases:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                ledger.order_ledger_events(rows)

class NewEstateRegistrationTests(unittest.TestCase):
    def test_post_snapshot_opening_cash_is_excluded_from_imported_snapshot(self):
        records = [
            {"estate": "Blackthorn", "opening_cash_gp": "572.11", "opening_day": "182"},
            {"estate": "Western Customs Tower", "opening_cash_gp": "3323.20", "opening_day": "335"},
        ]
        all_cash, snapshot_cash = ledger.opening_cash_maps(
            records, ["Blackthorn", "Western Customs Tower"], Decimal(231)
        )
        self.assertEqual(all_cash["Western Customs Tower"], Decimal("3323.20"))
        self.assertEqual(snapshot_cash["Western Customs Tower"], Decimal("0"))
        self.assertEqual(snapshot_cash["Blackthorn"], Decimal("572.11"))

    def test_confirmed_post_snapshot_account_only(self):
        record = dict(record_type="Estate registration", status="Registered", estate="New holding",
                      record_id="ADMIT-1", day="250", source_and_limits=json.dumps(
                          {"source": "accepted appointment", "steward": "Local steward"}))
        cutoff = Decimal(231)
        self.assertEqual(ledger.registered_estates([record], cutoff)["New holding"]["registered_day"], 250)
        self.assertNotIn("New holding", ledger.registered_estates([dict(record, status="Proposed")], cutoff))
        for records in ([record, record], [dict(record, day="200")], [dict(record, source_and_limits="{}")]):
            with self.assertRaises(ValueError):
                ledger.registered_estates(records, cutoff)


class HistoricalTaxAccrualTests(unittest.TestCase):
    def test_source_linked_accruals_are_not_assessed_twice_at_first_close(self):
        period = {"period_id": "TAX-59", "liability_id": "tax-opening"}
        config = {"source_period_id": "TAX-59", "source_assessment_gp": "72.37"}
        def row(ref, lid, delta, kind="tax_adjustment", **kw):
            return dict(estate="Blackthorn", status="posted", reference_id=ref,
                        liability_id=lid, liability_delta_gp=delta, event_type=kind, **kw)
        events = [row("source-event", "tax-opening", "30.00"),
                  row("TAX-59", "tax-opening", "-2.00"),
                  row("payment", "tax-opening", "-100.37", "tax_payment"),
                  row("TAX-272", "BT-TAX-272", "8.00")]
        self.assertEqual(blackthorn_tax.prior_period_assessment(events, period, config),
                         Decimal("100.37"))
        events.append(dict(events[0], estate="Miregate"))
        events.append(dict(events[0], status="forecast"))
        self.assertEqual(blackthorn_tax.prior_period_assessment(events, period, config),
                         Decimal("100.37"))

    def test_second_period_does_not_include_first_period_carry(self):
        config = {"source_period_id": "TAX-59", "source_assessment_gp": "72.37"}
        period = {"period_id": "TAX-272", "liability_id": "BT-TAX-272"}
        events = [dict(estate="Blackthorn", status="posted", event_type="tax_adjustment",
                       reference_id="source-event", liability_id="BT-TAX-272", liability_delta_gp="2.63")]
        self.assertEqual(blackthorn_tax.prior_period_assessment(events, period, config),
                         Decimal("2.63"))

if __name__ == "__main__":
    unittest.main()

