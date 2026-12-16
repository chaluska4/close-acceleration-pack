// Client for the stateless Python report API (app/main.py).
//
// Nothing here is a secret: the only configuration is the API's base URL
// (VITE_REPORT_API_URL). When it is not set the app is sample-only and every
// live action is hidden. The response is runtime-validated before the UI will
// accept it, because the shape comes over the network, not from this repo.

import type {
  ClosePayload,
  ControlStatus,
  KpisPayload,
  ManagementInsights,
  Meta,
  Rag,
  TaskStatus,
  VariancePayload,
} from "./types";
import { WORKBOOK_NAMES, type DownloadFile, type ExactFigures, type Report } from "./report";

const RAW_BASE: string = import.meta.env.VITE_REPORT_API_URL ?? "";
export const API_BASE: string = RAW_BASE.trim().replace(/\/+$/, "");
export const LIVE_ENABLED: boolean = API_BASE !== "";

export const MAX_FILE_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 60_000;

export type SourceKey = "upload" | "example_baseline" | "example_marketing_plus_1000";

export interface ApiIssue {
  code: string;
  row: number | null;
  field: string | null;
  message: string;
}

export interface Preview {
  source_format: "csv" | "xlsx";
  period_span: string;
  year: number;
  row_count: number;
  currency: string;
  warnings: { code: string; message: string }[];
}

/** A failure the UI can show. `retryable` = trying again may help. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly reference: string | null;
  readonly issues: ApiIssue[];
  readonly truncated: boolean;
  readonly retryable: boolean;

  constructor(init: {
    status: number;
    code: string;
    message: string;
    reference?: string | null;
    issues?: ApiIssue[];
    truncated?: boolean;
  }) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.reference = init.reference ?? null;
    this.issues = init.issues ?? [];
    this.truncated = init.truncated ?? false;
    this.retryable =
      init.status === 0 || init.status === 429 || init.status >= 500 || init.code === "timeout";
  }
}

// ---- small runtime-validation helpers ------------------------------------

type Obj = Record<string, unknown>;

function bad(_what: string): never {
  throw new ApiError({
    status: 502,
    code: "bad_response",
    message: "The report service returned something unexpected. Your previous results are unchanged.",
  });
}
function obj(v: unknown, what: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) bad(what);
  return v as Obj;
}
function arr(v: unknown, what: string, length?: number): unknown[] {
  if (!Array.isArray(v) || (length !== undefined && v.length !== length)) bad(what);
  return v;
}
function str(v: unknown, what: string): string {
  if (typeof v !== "string") bad(what);
  return v;
}
function num(v: unknown, what: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) bad(what);
  return v;
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[], what: string): T {
  if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) bad(what);
  return v as T;
}

const RAGS: readonly Rag[] = ["Green", "Amber", "Red", "N/A"];
const TASK_STATUSES: readonly TaskStatus[] = ["Complete", "In Progress", "Exception", "Blocked", "Not Started"];
const CONTROL_STATUSES: readonly ControlStatus[] = ["Effective", "Exception", "Not assessed"];

function validateKpis(v: unknown): KpisPayload {
  const o = obj(v, "kpis");
  const cards = arr(o.cards, "kpis.cards", 6);
  for (const c of cards) {
    const card = obj(c, "kpi card");
    str(card.key, "kpi key");
    str(card.label, "kpi label");
    num(card.value, "kpi value");
    num(card.target, "kpi target");
    oneOf(card.rag, RAGS, "kpi rag");
    oneOf(card.fmt, ["currency", "pct"] as const, "kpi fmt");
    obj(card.trend, "kpi trend");
  }
  const series = arr(o.series, "kpis.series", 12);
  for (const s of series) {
    const point = obj(s, "kpi series point");
    str(point.month, "series month");
    num(point.revenue_actual, "series revenue");
    num(point.gross_margin_pct, "series margin");
  }
  return o as unknown as KpisPayload;
}

function validateVariance(v: unknown): VariancePayload {
  const o = obj(v, "variance");
  str(o.month_label, "variance month");
  const wf = obj(o.waterfall, "waterfall");
  arr(wf.components, "waterfall components", 7);
  num(obj(wf.reconciliation, "reconciliation").difference, "reconciliation difference");
  const comps = obj(o.comparisons, "comparisons");
  for (const key of ["budget", "forecast"]) {
    const c = obj(comps[key], `comparison ${key}`);
    for (const r of arr(c.rows, `${key} rows`, 9)) {
      const row = obj(r, "variance row");
      str(row.line_item, "line item");
      num(row.actual, "row actual");
      if (typeof row.material !== "boolean") bad("row material");
    }
  }
  obj(o.narrative, "narrative");
  return o as unknown as VariancePayload;
}

function validateClose(v: unknown): ClosePayload {
  const o = obj(v, "close");
  for (const t of arr(o.calendar, "calendar", 10)) {
    const task = obj(t, "calendar task");
    str(task.task, "task name");
    oneOf(task.status, TASK_STATUSES, "task status");
  }
  const controls = arr(o.controls, "controls", 12);
  for (const c of controls) {
    const control = obj(c, "control");
    str(control.control_id, "control id");
    oneOf(control.status, CONTROL_STATUSES, "control status");
  }
  const cs = obj(o.controls_summary, "controls_summary");
  for (const k of ["controls_total", "controls_effective", "controls_exception", "controls_not_assessed"]) {
    num(cs[k], k);
  }
  obj(o.summary, "close summary");
  return o as unknown as ClosePayload;
}

function validateInsights(v: unknown): ManagementInsights {
  const o = obj(v, "management_insights");
  str(o.top_favorable, "insight");
  str(o.risk_action, "insight");
  if (o.management_note !== undefined) {
    const note = obj(o.management_note, "management_note");
    str(note.text, "note text");
    str(note.headline, "note headline");
    arr(note.sentences, "note sentences");
  }
  return o as unknown as ManagementInsights;
}

function validateExact(v: unknown): ExactFigures {
  const o = obj(v, "exact");
  const out: Partial<ExactFigures> = {};
  for (const k of ["gross_profit", "actual_oi", "budget_oi", "oi_variance", "bridge_residual"] as const) {
    const s = str(o[k], `exact.${k}`);
    if (!/^-?\d+\.\d{2}$/.test(s)) bad(`exact.${k}`);
    out[k] = s;
  }
  return out as ExactFigures;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Decode and verify all three workbooks. Throws (and releases anything it
 * already made) unless every file is present, the right size, and a real
 * OOXML package. */
function decodeWorkbooks(v: unknown): DownloadFile[] {
  const o = obj(v, "workbooks");
  const made: DownloadFile[] = [];
  try {
    for (const name of WORKBOOK_NAMES) {
      const entry = obj(o[name], `workbook ${name}`);
      const declared = num(entry.bytes, `${name} bytes`);
      const b64 = str(entry.base64, `${name} data`);
      let binary: string;
      try {
        binary = atob(b64);
      } catch {
        bad(`${name} encoding`);
      }
      if (binary.length !== declared || binary.length < 1000) bad(`${name} size`);
      if (binary.charCodeAt(0) !== 0x50 || binary.charCodeAt(1) !== 0x4b) bad(`${name} type`);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      made.push({ name, href: URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME })), bytes: declared });
    }
    return made;
  } catch (e) {
    for (const f of made) URL.revokeObjectURL(f.href);
    throw e;
  }
}

/** Turn a raw API body into a Report, or throw. Nothing is returned (and no
 * blob URL survives) unless the entire payload and all three files validate. */
export function parseRunResponse(raw: unknown, sourceKey: SourceKey = "upload"): Report {
  const o = obj(raw, "response");
  if (o.schema_version !== "close-pack-run/v1") bad("schema version");
  const runId = str(o.run_id, "run id");
  if (!/^CP-[0-9A-F]{6}$/.test(runId)) bad("run id");
  const generatedAt = str(o.generated_at, "generated_at");
  if (Number.isNaN(Date.parse(generatedAt))) bad("generated_at");
  const meta = obj(o.meta, "meta") as unknown as Meta;
  if (meta.mode !== "generated" || meta.run_id !== runId) bad("meta");
  str(meta.current_period_label, "meta period");

  const kpis = validateKpis(o.kpis);
  const variance = validateVariance(o.variance);
  const insights = validateInsights(o.management_insights);
  const close = validateClose(o.close);
  const exact = validateExact(o.exact);
  const downloads = decodeWorkbooks(o.workbooks);

  const source = str(o.source, "source");
  const kind = sourceKey === "example_baseline" ? "example" : sourceKey === "example_marketing_plus_1000" ? "revised" : "upload";
  return {
    mode: "generated",
    kind,
    sourceFormat: kind === "upload" ? (/\(Excel\)$/.test(source) ? "xlsx" : "csv") : null,
    meta,
    kpis,
    variance,
    insights,
    close,
    runId,
    generatedAt,
    source,
    exact,
    downloads,
  };
}

// ---- requests ---------------------------------------------------------------

async function parseError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  const e = typeof body === "object" && body !== null ? ((body as Obj).error as Obj | undefined) : undefined;
  const issues = Array.isArray(e?.issues) ? (e.issues as ApiIssue[]) : [];
  return new ApiError({
    status: res.status,
    code: typeof e?.code === "string" ? e.code : "http_error",
    message:
      typeof e?.message === "string"
        ? e.message
        : `The report service returned an error (${res.status}).`,
    reference: typeof e?.reference === "string" ? e.reference : null,
    issues,
    truncated: e?.truncated === true,
  });
}

async function post(path: string, file: Blob, filename: string, source: SourceKey | null, signal: AbortSignal) {
  const form = new FormData();
  form.append("file", file, filename);
  if (source !== null) form.append("source", source);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE}${path}`, {
      method: "POST",
      body: form,
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.any([signal, timeout]),
    });
  } catch (e) {
    if (signal.aborted) throw e; // the caller cancelled: let it propagate untouched
    if (timeout.aborted) {
      throw new ApiError({ status: 0, code: "timeout", message: "The request took too long. Try again." });
    }
    throw new ApiError({
      status: 0,
      code: "network",
      message: "Could not reach the report service. Try again in a moment.",
    });
  }
}

export async function validateFile(file: Blob, filename: string, signal: AbortSignal): Promise<Preview> {
  const res = await post("/v2/validate", file, filename, null, signal);
  if (!res.ok) throw await parseError(res);
  const o = obj(await res.json(), "validate response");
  if (o.valid !== true) bad("valid flag");
  return {
    source_format: oneOf(o.source_format, ["csv", "xlsx"] as const, "format"),
    period_span: str(o.period_span, "period span"),
    year: num(o.year, "year"),
    row_count: num(o.row_count, "row count"),
    currency: str(o.currency, "currency"),
    warnings: arr(o.warnings, "warnings").map((w) => {
      const x = obj(w, "warning");
      return { code: str(x.code, "warning code"), message: str(x.message, "warning message") };
    }),
  };
}

export async function generateReport(
  file: Blob,
  filename: string,
  source: SourceKey,
  signal: AbortSignal,
): Promise<Report> {
  const res = await post("/v2/generate", file, filename, source, signal);
  if (!res.ok) throw await parseError(res);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    bad("not JSON");
  }
  return parseRunResponse(json, source);
}
