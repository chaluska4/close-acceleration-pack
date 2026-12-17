"""
Close Acceleration Pack - stateless report API (V2).

Two endpoints turn one uploaded CSV/XLSX into the full report set:

    POST /v2/validate   multipart `file`  -> a preview (period span, rows, issues)
    POST /v2/generate   multipart `file`  -> payload + three workbooks (base64)

`/v2/generate` re-validates everything itself; it never trusts that the file
was validated first. There is no database, session, queue, account, durable
storage or outbound network call: each request parses the bytes, runs the
report in an isolated temp directory that is deleted afterwards, and
returns. Nothing is written to the repository.

Run locally (from the repository root):

    pip install -r requirements-api.txt
    uvicorn app.main:app --port 8000

Configuration (environment variables, all optional):
    CLOSE_PACK_ALLOWED_ORIGINS  comma-separated EXACT origins allowed by CORS
                                (default: the local Vite dev server)
    CLOSE_PACK_MAX_CONCURRENT   simultaneous report runs (default 2)
    CLOSE_PACK_TIMEOUT_SECONDS  per-request ceiling (default 45)
    CLOSE_PACK_RATE_PER_MINUTE  requests per client per minute (default 10)
    CLOSE_PACK_RATE_PER_HOUR    requests across all clients per hour, per
                                server instance (default 120)

IMPORTANT: CORS is not access control, and the in-memory limiter below is
per-instance only: every serverless instance starts with empty counters, so
it gives no global protection. Before this API is exposed publicly, enforce a
per-client rate limit at the edge (Vercel WAF), and keep the timeout and the
concurrency cap; without them, keep uploads local.

On Vercel (VERCEL=1 at runtime) the client is identified by the x-real-ip
header, which Vercel sets from the connecting address and does not let the
client spoof; everywhere else forwarded-address headers are ignored.
"""

import asyncio
import base64
import json
import logging
import os
import secrets
import sys
import tempfile
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Deque, Dict, List, Optional

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:  # the engine lives at the repo root
    sys.path.insert(0, str(REPO_ROOT))

# Vercel sets VERCEL=1 in every deployment, at build and at runtime.
ON_VERCEL = os.environ.get("VERCEL") == "1"
if ON_VERCEL:
    # Only the temp directory is writable in a Vercel function; give
    # matplotlib (imported by the engine below) a cache directory there.
    os.environ.setdefault("MPLCONFIGDIR", os.path.join(tempfile.gettempdir(), "matplotlib"))

from close_pack import inputs, report_run  # noqa: E402
from close_pack.inputs import InputValidationError, MAX_FILE_BYTES  # noqa: E402

SCHEMA_VERSION = "close-pack-run/v1"
MAX_RESPONSE_BYTES = 3_500_000          # whole serialized response, base64 included
MULTIPART_OVERHEAD = 64 * 1024          # headroom over the file limit for form framing
MAX_REQUEST_BYTES = MAX_FILE_BYTES + MULTIPART_OVERHEAD

log = logging.getLogger("close_pack.api")


def _env_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.environ.get(name, default)))
    except ValueError:
        return default


MAX_CONCURRENT = _env_int("CLOSE_PACK_MAX_CONCURRENT", 2)
TIMEOUT_SECONDS = _env_int("CLOSE_PACK_TIMEOUT_SECONDS", 45)
RATE_PER_MINUTE = _env_int("CLOSE_PACK_RATE_PER_MINUTE", 10)
RATE_PER_HOUR = _env_int("CLOSE_PACK_RATE_PER_HOUR", 120)
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get(
    "CLOSE_PACK_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

# Labels the client may choose for a run. Free text from the client is never
# stored or echoed (a filename is user content), so the source line comes
# from this fixed set.
SOURCE_LABELS = {
    "upload": "Uploaded file",
    "example_baseline": "Example: Beacon baseline (synthetic)",
    "example_marketing_plus_1000": "Example: +$1,000 December marketing (synthetic)",
}

_EXECUTOR = ThreadPoolExecutor(max_workers=MAX_CONCURRENT, thread_name_prefix="report")
_slots: Optional[asyncio.Semaphore] = None
_client_hits: Dict[str, Deque[float]] = {}
_global_hits: Deque[float] = deque()


def _semaphore() -> asyncio.Semaphore:
    global _slots
    if _slots is None:
        _slots = asyncio.Semaphore(MAX_CONCURRENT)
    return _slots


app = FastAPI(
    title="Close Acceleration Pack API", version="2.0",
    docs_url=None, redoc_url=None, openapi_url=None,  # expose only the intended endpoints
)
app.add_middleware(
    CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"], allow_credentials=False, max_age=600,
)


# ---------------------------------------------------------------------------
# Plumbing: errors, body limit, rate limit
# ---------------------------------------------------------------------------

def _ref() -> str:
    return secrets.token_hex(4)


def _json(status: int, body: dict, headers: Optional[dict] = None) -> Response:
    data = json.dumps(body, allow_nan=False, separators=(",", ":")).encode("utf-8")
    h = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    if headers:
        h.update(headers)
    return Response(content=data, status_code=status, media_type="application/json", headers=h)


def _error(status: int, code: str, message: str, ref: Optional[str] = None, issues: Optional[list] = None,
           truncated: bool = False, headers: Optional[dict] = None) -> Response:
    body = {"error": {"code": code, "message": message, "reference": ref or _ref()}}
    if issues is not None:
        body["error"]["issues"] = issues
        body["error"]["truncated"] = truncated
    return _json(status, body, headers)


class _BodyTooLarge(Exception):
    pass


class BodyLimitMiddleware:
    """Refuses oversized request bodies BEFORE the multipart parser spools
    them, whether the size is declared (Content-Length) or streamed."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        declared = dict(scope["headers"]).get(b"content-length")
        if declared is not None:
            try:
                too_big = int(declared) > MAX_REQUEST_BYTES
            except ValueError:
                too_big = True
            if too_big:
                return await self._reject(scope, receive, send)
        seen = 0
        started = False

        async def counted_receive():
            nonlocal seen
            msg = await receive()
            if msg["type"] == "http.request":
                seen += len(msg.get("body", b""))
                if seen > MAX_REQUEST_BYTES:
                    raise _BodyTooLarge()
            return msg

        async def tracking_send(msg):
            nonlocal started
            if msg["type"] == "http.response.start":
                started = True
            await send(msg)

        try:
            await self.app(scope, counted_receive, tracking_send)
        except _BodyTooLarge:
            if not started:
                await self._reject(scope, receive, send)

    async def _reject(self, scope, receive, send):
        resp = _error(413, "file_too_large",
                      f"The upload is larger than the {MAX_FILE_BYTES // 1024 // 1024} MiB limit.")
        await resp(scope, receive, send)


app.add_middleware(BodyLimitMiddleware)


def _client_key(request: Request) -> str:
    """Who to count a request against. Behind Vercel the socket peer is the
    platform's proxy, so use x-real-ip, which Vercel overwrites with the
    connecting address. Off Vercel a client could set that header itself, so
    it is ignored and the socket address is used."""
    if ON_VERCEL:
        real = request.headers.get("x-real-ip", "").strip()
        if real:
            return real
    return request.client.host if request.client else "unknown"


def _check_rate(request: Request) -> Optional[Response]:
    now = time.monotonic()
    host = _client_key(request)
    hits = _client_hits.setdefault(host, deque())
    while hits and now - hits[0] > 60:
        hits.popleft()
    while _global_hits and now - _global_hits[0] > 3600:
        _global_hits.popleft()
    if len(hits) >= RATE_PER_MINUTE or len(_global_hits) >= RATE_PER_HOUR:
        return _error(429, "rate_limited", "Too many requests. Wait a minute and try again.",
                      headers={"Retry-After": "60"})
    hits.append(now)
    _global_hits.append(now)
    if len(_client_hits) > 1024:  # bound the table
        for k in [k for k, v in _client_hits.items() if not v or now - v[-1] > 60]:
            _client_hits.pop(k, None)
    return None


@app.exception_handler(RequestValidationError)
async def _bad_request(request, _exc):
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        return _error(415, "unsupported_media_type", "Send the file as multipart/form-data.")
    return _error(422, "bad_request", "Send the file as multipart form data in a field named 'file'.")


@app.exception_handler(Exception)
async def _unexpected(_request, exc):
    ref = _ref()
    log.error("unhandled error ref=%s type=%s", ref, type(exc).__name__)  # no message: it could echo input
    return _error(500, "server_error", "Something went wrong generating the report. Try again.", ref=ref)


# ---------------------------------------------------------------------------
# Work
# ---------------------------------------------------------------------------

async def _read_file(file: UploadFile) -> bytes:
    data = await file.read(MAX_FILE_BYTES + 1)
    await file.close()
    return data


async def _run_limited(fn, ref: str):
    """Run blocking `fn` on the bounded worker pool: at most MAX_CONCURRENT
    at once (429 when full), and at most TIMEOUT_SECONDS of waiting. A slot is
    freed when the work actually finishes, not when a client gives up."""
    sem = _semaphore()
    if sem.locked():
        return None, _error(429, "busy", "The report service is busy. Try again in a moment.", ref=ref,
                            headers={"Retry-After": "5"})
    await sem.acquire()
    loop = asyncio.get_running_loop()
    fut = loop.run_in_executor(_EXECUTOR, fn)

    def _done(f):
        sem.release()
        if not f.cancelled():
            f.exception()  # retrieve, so an abandoned failure is not logged as unretrieved

    fut.add_done_callback(_done)
    try:
        return await asyncio.wait_for(asyncio.shield(fut), timeout=TIMEOUT_SECONDS), None
    except asyncio.TimeoutError:
        return None, _error(503, "timeout", "The report took too long to generate. Try again.", ref=ref)


def _validation_response(exc: InputValidationError, ref: str) -> Response:
    code = {413: "file_too_large", 415: "unsupported_file"}.get(exc.status, "invalid_data")
    message = {
        413: "The file exceeds a size limit.",
        415: "This file type or content is not supported.",
    }.get(exc.status, "The file has problems that must be fixed before reports can be generated.")
    return _error(exc.status, code, message, ref=ref, issues=[i.to_dict() for i in exc.issues],
                  truncated=exc.truncated)


def _warnings(parsed: inputs.ParsedInput) -> List[dict]:
    out = [{
        "code": "forecast_unverified",
        "message": "The forecast is used as supplied; its creation date cannot be verified from this file.",
    }]
    for a, b in (("actual", "budget"), ("actual", "forecast"), ("budget", "forecast")):
        same = all(parsed.amounts[(a, p, l)] == parsed.amounts[(b, p, l)]
                   for p in parsed.periods for l in
                   {k[2] for k in parsed.amounts if k[0] == a})
        if same:
            out.append({"code": "identical_scenarios",
                        "message": f"The {a} and {b} values are identical, so every {a}-vs-{b} variance will be zero."})
    return out


def _source_label(label: Optional[str], parsed: inputs.ParsedInput) -> str:
    if label in SOURCE_LABELS and label != "upload":
        return SOURCE_LABELS[label]
    return f"Uploaded file ({'Excel' if parsed.source_format == 'xlsx' else 'CSV'})"


def _do_validate(data: bytes, filename: str) -> dict:
    parsed = inputs.parse_upload(filename, data)
    return {
        "schema_version": inputs.SCHEMA_VERSION,
        "valid": True,
        "source_format": parsed.source_format,
        "period_span": parsed.period_span,
        "year": parsed.year,
        "row_count": parsed.row_count,
        "currency": "USD",
        "issues": [],
        "warnings": _warnings(parsed),
    }


def _do_generate(data: bytes, filename: str, label: Optional[str]) -> bytes:
    parsed = inputs.parse_upload(filename, data)  # full validation, every time
    result = report_run.run_report(parsed, source=_source_label(label, parsed))
    body = {
        "schema_version": SCHEMA_VERSION,
        "run_id": result.run_id,
        "generated_at": result.generated_at,
        "source": result.context.source,
        "meta": result.payload["meta"],
        "kpis": result.payload["kpis"],
        "variance": result.payload["variance"],
        "management_insights": result.payload["management_insights"],
        "close": result.payload["close"],
        "exact": result.payload["exact"],
        "workbooks": {
            name: {"bytes": len(blob), "base64": base64.b64encode(blob).decode("ascii")}
            for name, blob in result.workbooks.items()
        },
    }
    return json.dumps(body, allow_nan=False, separators=(",", ":")).encode("utf-8")


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/v2/health")
async def health() -> Response:
    return _json(200, {"status": "ok", "schema_version": SCHEMA_VERSION})


@app.post("/v2/validate")
async def validate(request: Request, file: UploadFile = File(...)) -> Response:
    ref, t0 = _ref(), time.monotonic()
    if (limited := _check_rate(request)) is not None:
        return limited
    data = await _read_file(file)
    if len(data) > MAX_FILE_BYTES:
        return _error(413, "file_too_large", f"The file is larger than the {MAX_FILE_BYTES // 1024 // 1024} MiB limit.", ref)
    filename = file.filename or ""
    try:
        result, err = await _run_limited(lambda: _do_validate(data, filename), ref)
    except InputValidationError as exc:
        _log(ref, exc.status, t0, len(data), 0)
        return _validation_response(exc, ref)
    if err is not None:
        return err
    out = _json(200, result)
    _log(ref, 200, t0, len(data), len(out.body))
    return out


@app.post("/v2/generate")
async def generate(request: Request, file: UploadFile = File(...), source: Optional[str] = Form(None)) -> Response:
    ref, t0 = _ref(), time.monotonic()
    if (limited := _check_rate(request)) is not None:
        return limited
    data = await _read_file(file)
    if len(data) > MAX_FILE_BYTES:
        return _error(413, "file_too_large", f"The file is larger than the {MAX_FILE_BYTES // 1024 // 1024} MiB limit.", ref)
    filename = file.filename or ""
    try:
        body, err = await _run_limited(lambda: _do_generate(data, filename, source), ref)
    except InputValidationError as exc:
        _log(ref, exc.status, t0, len(data), 0)
        return _validation_response(exc, ref)
    except report_run.ReportIntegrityError:
        log.error("integrity failure ref=%s", ref)
        return _error(500, "reconciliation_failed",
                      "The reports did not reconcile, so nothing was published. No partial results were produced.", ref)
    if err is not None:
        return err
    if len(body) > MAX_RESPONSE_BYTES:
        log.error("response too large ref=%s bytes=%d", ref, len(body))
        return _error(500, "response_too_large", "The generated reports are too large to return.", ref)
    _log(ref, 200, t0, len(data), len(body))
    return Response(content=body, status_code=200, media_type="application/json",
                    headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


def _log(ref: str, status: int, t0: float, in_bytes: int, out_bytes: int) -> None:
    # Operational facts only: never a filename, cell value or client address.
    log.info("ref=%s status=%d ms=%d in_bytes=%d out_bytes=%d", ref, status,
             int((time.monotonic() - t0) * 1000), in_bytes, out_bytes)
