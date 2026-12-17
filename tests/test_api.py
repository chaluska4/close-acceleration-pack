"""
The report API (app/main.py): contract, safe failures, limits, concurrency,
and that nothing about the uploaded file leaks into responses or logs.
"""

import asyncio
import base64
import glob
import io
import json
import logging
import os
import sys
import tempfile
import time
import unittest
from decimal import Decimal
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _support as S  # noqa: E402

import httpx  # noqa: E402
import openpyxl  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import main as api  # noqa: E402
from close_pack import report_run, templates  # noqa: E402

CSV = templates.render_csv(S.baseline())
XLSX = templates.render_xlsx(S.baseline())
PLUS = templates.render_csv(S.marketing_plus_1000())


def files(data, name="data.csv"):
    return {"file": (name, data, "application/octet-stream")}


def reset_state():
    api._slots = None
    api._client_hits.clear()
    api._global_hits.clear()


class ApiCase(unittest.TestCase):
    def setUp(self):
        reset_state()
        self._ctx = TestClient(api.app, raise_server_exceptions=False)
        self.client = self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)
        reset_state()

    def temp_dirs(self):
        return set(glob.glob(os.path.join(tempfile.gettempdir(), "close_pack_run_*")))


class TestContract(ApiCase):
    def test_validate_returns_a_preview(self):
        for name, data, fmt in (("a.csv", CSV, "csv"), ("a.xlsx", XLSX, "xlsx")):
            r = self.client.post("/v2/validate", files=files(data, name))
            self.assertEqual(r.status_code, 200, r.text)
            body = r.json()
            self.assertEqual((body["valid"], body["source_format"], body["row_count"], body["currency"],
                              body["period_span"], body["issues"]), (True, fmt, 12, "USD", "2025-01 to 2025-12", []))
            self.assertEqual(r.headers["cache-control"], "no-store")
            self.assertTrue(any(w["code"] == "forecast_unverified" for w in body["warnings"]))

    def test_generate_returns_one_versioned_response_with_three_workbooks(self):
        before = self.temp_dirs()
        r = self.client.post("/v2/generate", files=files(CSV), data={"source": "example_baseline"})
        self.assertEqual(r.status_code, 200, r.text[:300])
        self.assertEqual(r.headers["cache-control"], "no-store")
        body = r.json()
        for key in ("schema_version", "run_id", "generated_at", "source", "meta", "kpis", "variance",
                    "management_insights", "close", "workbooks"):
            self.assertIn(key, body)
        self.assertEqual(body["schema_version"], "close-pack-run/v1")
        self.assertEqual(body["source"], "Example: Beacon baseline (synthetic)")
        self.assertEqual(set(body["workbooks"]), {"kpi_dashboard.xlsx", "variance_analysis.xlsx", "close_checklist.xlsx"})
        for name, wbk in body["workbooks"].items():
            blob = base64.b64decode(wbk["base64"], validate=True)
            self.assertEqual(len(blob), wbk["bytes"])
            wb = openpyxl.load_workbook(io.BytesIO(blob))
            self.assertIn(body["run_id"], wb.properties.subject)
        self.assertEqual(body["meta"]["run_id"], body["run_id"])
        self.assertLess(len(r.content), api.MAX_RESPONSE_BYTES)
        self.assertEqual(self.temp_dirs(), before)

    def test_the_marketing_example_goes_through_the_normal_path_and_changes_only_oi(self):
        a = self.client.post("/v2/generate", files=files(CSV)).json()
        b = self.client.post("/v2/generate", files=files(PLUS)).json()
        self.assertNotEqual(a["run_id"], b["run_id"])
        oi = lambda r: Decimal(r["exact"]["actual_oi"])
        self.assertEqual(oi(a) - oi(b), Decimal("1000.00"))
        self.assertEqual(Decimal(b["exact"]["oi_variance"]), Decimal("-59521.26"))

    def test_csv_and_xlsx_produce_the_same_numbers(self):
        a = self.client.post("/v2/generate", files=files(CSV)).json()
        b = self.client.post("/v2/generate", files=files(XLSX, "a.xlsx")).json()
        self.assertEqual(a["exact"], b["exact"])
        self.assertEqual(a["kpis"]["cards"], b["kpis"]["cards"])
        self.assertEqual(a["variance"], b["variance"])

    def test_only_the_intended_endpoints_exist(self):
        for path in ("/docs", "/redoc", "/openapi.json", "/", "/v2", "/admin"):
            self.assertEqual(self.client.get(path).status_code, 404, path)
        self.assertEqual(self.client.get("/v2/health").json()["status"], "ok")
        self.assertEqual(self.client.get("/v2/generate").status_code, 405)


class TestSafeFailures(ApiCase):
    def bad_rows(self):
        rows = S.csv_rows(S.baseline())
        return rows

    def test_generate_revalidates_without_a_prior_validate_call(self):
        rows = self.bad_rows()
        rows[7][rows[0].index("actual_cogs")] = "-5"
        r = self.client.post("/v2/generate", files=files(S.rows_to_csv(rows)))
        self.assertEqual(r.status_code, 422)
        err = r.json()["error"]
        self.assertEqual(err["code"], "invalid_data")
        self.assertEqual((err["issues"][0]["row"], err["issues"][0]["field"], err["issues"][0]["code"]),
                         (8, "actual_cogs", "negative_amount"))
        self.assertIn("reference", err)
        self.assertNotIn("workbooks", r.json())
        self.assertNotIn("kpis", r.json())

    def test_status_codes(self):
        self.assertEqual(self.client.post("/v2/generate", files=files(b"x" * (api.MAX_FILE_BYTES + 10))).status_code, 413)
        self.assertEqual(self.client.post("/v2/generate", files=files(b"\x89PNG\r\n\x1a\n\x00\x01")).status_code, 415)
        self.assertEqual(self.client.post("/v2/generate", files=files(b"")).status_code, 422)
        self.assertEqual(self.client.post("/v2/generate", json={"a": 1}).status_code, 415)
        self.assertEqual(self.client.post("/v2/generate", files={"other": ("x.csv", CSV)}).status_code, 422)
        self.assertEqual(self.client.post("/v2/generate", files=files(templates.render_xlsx(S.baseline())[:200], "x.xlsx")).status_code, 415)
        for r in (self.client.post("/v2/generate", files=files(b"x" * (api.MAX_FILE_BYTES + 10))),
                  self.client.post("/v2/generate", files=files(b"\x00\x01"))):
            self.assertEqual(r.headers["cache-control"], "no-store")

    def test_responses_never_echo_filenames_or_cell_values_or_paths(self):
        rows = self.bad_rows()
        rows[2][rows[0].index("actual_marketing")] = "ZEBRA-SECRET-77"
        rows[0].append("SECRETHEADER")
        for r in rows[1:]:
            r.append("x")
        resp = self.client.post("/v2/generate", files=files(S.rows_to_csv(rows), "Acme Payroll CONFIDENTIAL.csv"))
        self.assertEqual(resp.status_code, 422)
        for banned in ("ZEBRA-SECRET-77", "SECRETHEADER", "Acme", "CONFIDENTIAL", "Traceback", "/Users/", "site-packages"):
            self.assertNotIn(banned, resp.text)

    def test_an_unexpected_failure_is_a_generic_5xx_with_a_reference(self):
        with mock.patch.object(report_run.excel_export, "build_kpi_workbook", side_effect=RuntimeError("secret /Users/x path")):
            r = self.client.post("/v2/generate", files=files(CSV))
        self.assertEqual(r.status_code, 500)
        err = r.json()["error"]
        self.assertEqual(err["code"], "server_error")
        self.assertNotIn("secret", r.text)
        self.assertNotIn("/Users", r.text)
        self.assertEqual(len(err["reference"]), 8)

    def test_a_reconciliation_failure_publishes_nothing(self):
        with mock.patch.object(report_run, "verify_bridge_in_cents", side_effect=report_run.ReportIntegrityError("x")):
            r = self.client.post("/v2/generate", files=files(CSV))
        self.assertEqual(r.status_code, 500)
        self.assertEqual(r.json()["error"]["code"], "reconciliation_failed")
        self.assertNotIn("workbooks", r.json())

    def test_temp_dirs_are_cleaned_after_failures(self):
        before = self.temp_dirs()
        with mock.patch.object(report_run.excel_export, "build_close_workbook", side_effect=RuntimeError("x")):
            self.client.post("/v2/generate", files=files(CSV))
        self.client.post("/v2/generate", files=files(b"\x00\x01"))
        self.assertEqual(self.temp_dirs(), before)

    def test_logs_carry_no_filenames_values_or_addresses(self):
        rows = self.bad_rows()
        rows[3][rows[0].index("actual_cogs")] = "LOGLEAK-99"
        with self.assertLogs("close_pack.api", level="INFO") as cm:
            self.client.post("/v2/generate", files=files(CSV, "private-name.csv"))
            self.client.post("/v2/generate", files=files(S.rows_to_csv(rows), "private-name.csv"))
            with mock.patch.object(report_run.excel_export, "build_kpi_workbook", side_effect=RuntimeError("LOGLEAK-msg")):
                self.client.post("/v2/generate", files=files(CSV, "private-name.csv"))
        text = "\n".join(cm.output)
        for banned in ("private-name", "LOGLEAK", "testclient", "127.0.0.1", "actual_cogs"):
            self.assertNotIn(banned, text)
        self.assertIn("status=200", text)
        self.assertIn("in_bytes=", text)


class TestLimitsAndCors(ApiCase):
    def test_rate_limit(self):
        with mock.patch.object(api, "RATE_PER_MINUTE", 3):
            responses = [self.client.post("/v2/validate", files=files(CSV)) for _ in range(5)]
        self.assertEqual([r.status_code for r in responses], [200, 200, 200, 429, 429])
        self.assertEqual(responses[-1].json()["error"]["code"], "rate_limited")
        self.assertEqual(responses[-1].headers["retry-after"], "60")

    def test_forwarded_headers_cannot_dodge_the_limit_off_vercel(self):
        with mock.patch.object(api, "ON_VERCEL", False), mock.patch.object(api, "RATE_PER_MINUTE", 3):
            codes = [self.client.post("/v2/validate", files=files(CSV), headers={
                "x-real-ip": f"203.0.113.{i}", "x-forwarded-for": f"198.51.100.{i}"}).status_code for i in range(5)]
        self.assertEqual(codes, [200, 200, 200, 429, 429])

    def test_on_vercel_each_client_ip_has_its_own_budget(self):
        with mock.patch.object(api, "ON_VERCEL", True), mock.patch.object(api, "RATE_PER_MINUTE", 3):
            a = [self.client.post("/v2/validate", files=files(CSV), headers={"x-real-ip": "203.0.113.7"}).status_code
                 for _ in range(4)]
            b = self.client.post("/v2/validate", files=files(CSV), headers={"x-real-ip": "203.0.113.8"}).status_code
            # a missing header falls back to the socket address, never to a shared "unknown" bucket
            c = self.client.post("/v2/validate", files=files(CSV)).status_code
        self.assertEqual(a, [200, 200, 200, 429])
        self.assertEqual((b, c), (200, 200))

    def test_hourly_cap_is_shared_by_all_clients_of_an_instance(self):
        with mock.patch.object(api, "ON_VERCEL", True), mock.patch.object(api, "RATE_PER_HOUR", 2):
            codes = [self.client.post("/v2/validate", files=files(CSV), headers={"x-real-ip": f"203.0.113.{i}"}).status_code
                     for i in range(3)]
        self.assertEqual(codes, [200, 200, 429])

    def test_cors_allows_only_exact_configured_origins(self):
        ok = self.client.options("/v2/generate", headers={"Origin": "http://localhost:5173",
                                                          "Access-Control-Request-Method": "POST"})
        self.assertEqual(ok.headers.get("access-control-allow-origin"), "http://localhost:5173")
        for origin in ("https://evil.example", "http://localhost:5174", "http://localhost:5173.evil.example", "null"):
            r = self.client.options("/v2/generate", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
            self.assertNotIn("access-control-allow-origin", r.headers, origin)
        self.assertNotIn("access-control-allow-credentials", ok.headers)

    def test_slow_work_times_out_then_frees_its_slot(self):
        def slow(data, name):
            time.sleep(0.4)
            return {"valid": True}
        with mock.patch.object(api, "_do_validate", slow), mock.patch.object(api, "TIMEOUT_SECONDS", 0.05):
            r = self.client.post("/v2/validate", files=files(CSV))
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.json()["error"]["code"], "timeout")
        time.sleep(0.6)  # the abandoned job really finishes, then its slot is released
        self.assertEqual(self.client.post("/v2/validate", files=files(CSV)).status_code, 200)


class TestConcurrency(unittest.TestCase):
    """Real concurrent requests on one event loop (httpx ASGI transport)."""

    def setUp(self):
        reset_state()

    def tearDown(self):
        reset_state()

    def run_async(self, coro_fn):
        async def main():
            transport = httpx.ASGITransport(app=api.app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                return await coro_fn(client)
        return asyncio.run(main())

    def test_busy_service_returns_429_and_recovers(self):
        def slow(data, name):
            time.sleep(0.5)
            return {"valid": True}

        async def go(client):
            with mock.patch.object(api, "_do_validate", slow), mock.patch.object(api, "MAX_CONCURRENT", 1):
                api._slots = asyncio.Semaphore(1)
                first = asyncio.create_task(client.post("/v2/validate", files=files(CSV)))
                await asyncio.sleep(0.1)
                second = await client.post("/v2/validate", files=files(CSV))
                return (await first), second

        first, second = self.run_async(go)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 429)
        self.assertEqual(second.json()["error"]["code"], "busy")
        self.assertEqual(second.headers.get("retry-after"), "5")

    def test_parallel_generates_with_different_inputs_stay_separate(self):
        variants = [templates.with_changed_amount(S.baseline(), "actual", "2025-12", "Marketing", Decimal(i * 500))
                    for i in range(2)]
        blobs = [templates.render_csv(v) for v in variants]

        async def go(client):
            return await asyncio.gather(*[client.post("/v2/generate", files=files(b)) for b in blobs])

        before = set(glob.glob(os.path.join(tempfile.gettempdir(), "close_pack_run_*")))
        results = self.run_async(go)
        self.assertEqual([r.status_code for r in results], [200, 200])
        bodies = [r.json() for r in results]
        self.assertNotEqual(bodies[0]["run_id"], bodies[1]["run_id"])
        self.assertEqual(Decimal(bodies[0]["exact"]["actual_oi"]) - Decimal(bodies[1]["exact"]["actual_oi"]), Decimal("500.00"))
        for body in bodies:
            wb = openpyxl.load_workbook(io.BytesIO(base64.b64decode(body["workbooks"]["close_checklist.xlsx"]["base64"])))
            self.assertIn(body["run_id"], wb.properties.subject)
        self.assertEqual(set(glob.glob(os.path.join(tempfile.gettempdir(), "close_pack_run_*"))), before)

    def test_a_cancelled_request_does_not_leak_a_slot_or_temp_dir(self):
        before = set(glob.glob(os.path.join(tempfile.gettempdir(), "close_pack_run_*")))

        async def go(client):
            task = asyncio.create_task(client.post("/v2/generate", files=files(CSV)))
            await asyncio.sleep(0.15)
            task.cancel()
            try:
                await task
            except BaseException:  # noqa: BLE001
                pass
            await asyncio.sleep(2.5)   # let the abandoned run finish and release its slot
            return await client.post("/v2/validate", files=files(CSV))

        r = self.run_async(go)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(set(glob.glob(os.path.join(tempfile.gettempdir(), "close_pack_run_*"))), before)


if __name__ == "__main__":
    unittest.main()
