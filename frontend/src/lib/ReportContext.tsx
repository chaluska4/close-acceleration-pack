// The single source of "what report is on screen".
//
// The active report is either the packaged static sample or a report the
// Python API generated. It lives here, above the routes, so Layout and all
// four tabs read the same thing (via useReport in ./useReport).
//
// Rules this provider enforces:
//  * Selecting a file never transmits anything; only Check / Generate / Run
//    example do.
//  * Picking a different file invalidates any earlier validation.
//  * One request at a time: repeat submissions are ignored while busy (a
//    synchronous in-flight flag, so even a same-tick double click is caught),
//    and a response that arrives after the user moved on (new file, reset,
//    another run) is discarded (request token + AbortController).
//  * The active report is replaced only after the whole payload and all three
//    workbooks validated. A failure keeps the previous results and says so.
//  * Nothing is persisted: no storage, no URL parameters. Refresh = sample.
//  * Download blobs are released whenever a report is replaced or reset.

import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import {
  ApiError,
  LIVE_ENABLED,
  MAX_FILE_BYTES,
  generateReport,
  validateFile,
  type SourceKey,
} from "./api";
import { getSampleReport, releaseReport, type Report } from "./report";
import {
  Ctx,
  type ContextValue,
  type ExampleComparison,
  type ExampleKind,
  type FileStatus,
  type Phase,
  type RunActions,
  type RunFailure,
  type RunState,
} from "./useReport";
import type { Draft } from "./scenario";
import { checkFailureTitle } from "./failure";
import type { Preview } from "./api";

type Action =
  | { type: "draft"; draft: Draft }
  | { type: "select"; file: File }
  | { type: "busy"; phase: "checking" | "generating"; progress: string | null; fileStatus?: FileStatus; origin: "file" | "example" }
  | { type: "progress"; progress: string }
  | { type: "checked"; preview: Preview }
  | { type: "generated"; report: Report; comparison: ExampleComparison | null }
  | { type: "failed"; failure: RunFailure; phase: Phase; fileStatus?: FileStatus; origin?: "file" }
  | { type: "cancelled" }
  | { type: "dismiss" }
  | { type: "clear_file" }
  | { type: "reset"; sample: Report };

function reducer(state: RunState, action: Action): RunState {
  switch (action.type) {
    case "draft":
      return { ...state, draft: action.draft };
    case "select":
      // A new file invalidates earlier validation and any earlier error.
      return { ...state, phase: "selected", file: action.file, fileStatus: "selected", preview: null, failure: null, progress: null, origin: "file" };
    case "busy":
      return { ...state, phase: action.phase, progress: action.progress, failure: null, fileStatus: action.fileStatus ?? state.fileStatus, origin: action.origin };
    case "progress":
      return { ...state, progress: action.progress };
    case "checked":
      return { ...state, phase: "checked", preview: action.preview, progress: null, fileStatus: "checked" };
    case "generated":
      return {
        ...state,
        // An upload's preview is used up by generating; an example run leaves
        // a selected or checked file exactly as it was.
        phase: action.report.kind === "upload" ? "selected" : state.preview ? "checked" : state.file ? "selected" : "idle",
        progress: null,
        failure: null,
        active: action.report, draft: null,
        comparison: action.comparison,
        preview: action.report.kind === "upload" ? null : state.preview,
        fileStatus: action.report.kind === "upload" ? "generated" : state.fileStatus,
      };
    case "failed":
      return { ...state, phase: action.phase, progress: null, failure: action.failure, fileStatus: action.fileStatus ?? state.fileStatus, origin: action.origin ?? state.origin };
    case "cancelled": {
      // Nothing on screen changes. A check that was cancelled may or may not
      // have reached the service, so the file is no longer called "not sent".
      const wasSending = state.fileStatus === "checking" || state.fileStatus === "generating";
      return {
        ...state,
        phase: state.file ? (state.preview ? "checked" : "selected") : "idle",
        progress: null,
        fileStatus: wasSending ? (state.preview ? "checked" : "cancelled") : state.fileStatus,
      };
    }
    case "dismiss":
      return { ...state, failure: null };
    case "clear_file":
      return { ...state, phase: "idle", file: null, fileStatus: null, preview: null, failure: null, progress: null };
    case "reset":
      return { phase: "idle", progress: null, file: null, fileStatus: null, preview: null, failure: null, active: action.sample, draft: null, comparison: null, origin: null };
  }
}

const TEMPLATE_BASE = `${import.meta.env.BASE_URL}templates/`;
const EXAMPLE_FILES: Record<ExampleKind, { path: string; source: SourceKey }> = {
  baseline: { path: "beacon-baseline.csv", source: "example_baseline" },
  marketing: { path: "beacon-dec-marketing-plus-1000.csv", source: "example_marketing_plus_1000" },
};

type Attempt = { kind: "check" } | { kind: "generate" } | { kind: "example"; example: ExampleKind };

/** The service read the file and refused it (as opposed to the attempt not completing). */
const REJECTED_STATUSES = new Set([400, 413, 415, 422]);

function toFailure(e: unknown, title: string): RunFailure {
  if (e instanceof ApiError) {
    return {
      kind: REJECTED_STATUSES.has(e.status) ? "rejected" : "failed",
      title,
      message: e.message,
      issues: e.issues,
      truncated: e.truncated,
      reference: e.reference,
      retryable: e.retryable,
    };
  }
  return { kind: "failed", title, message: "Something went wrong. Try again.", issues: [], truncated: false, reference: null, retryable: true };
}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

function checkFileLocally(file: File): string | null {
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_FILE_BYTES) return "That file is larger than the 1 MiB limit.";
  if (!/\.(csv|xlsx)$/i.test(file.name)) return "Choose a .csv or .xlsx file (use the template).";
  return null;
}

const INITIAL: RunState = {
  phase: "idle", progress: null, file: null, fileStatus: null, preview: null, failure: null,
  active: getSampleReport(), draft: null, comparison: null, origin: null,
};

export function ReportProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  // The newest committed state, readable from async callbacks.
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; });

  const token = useRef(0);
  const aborter = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const lastAttempt = useRef<Attempt | null>(null);

  /** Start an operation: cancels any older one and returns its identity. */
  const begin = useCallback(() => {
    aborter.current?.abort();
    const ac = new AbortController();
    aborter.current = ac;
    token.current += 1;
    inFlight.current = true;
    return { id: token.current, signal: ac.signal };
  }, []);
  const isCurrent = useCallback((id: number) => id === token.current, []);
  const finish = useCallback((id: number) => { if (id === token.current) inFlight.current = false; }, []);
  /** Invalidate whatever is in flight (new selection, reset). */
  const cancelInFlight = useCallback(() => {
    aborter.current?.abort();
    token.current += 1;
    inFlight.current = false;
  }, []);

  /** Swap the shown report; free the blobs of whatever it replaces. */
  const installReport = useCallback((report: Report, comparison: ExampleComparison | null, id: number) => {
    // A response that arrived after the user moved on is discarded whole,
    // and what is currently on screen is left alone.
    if (!isCurrent(id)) {
      releaseReport(report);
      if (comparison) releaseReport(comparison.original);
      return;
    }
    const prev = stateRef.current;
    const keep = new Set<Report>([report, ...(comparison ? [comparison.original, comparison.revised] : [])]);
    for (const old of [prev.active, prev.comparison?.original ?? null, prev.comparison?.revised ?? null]) {
      if (old && !keep.has(old)) releaseReport(old);
    }
    finish(id);
    dispatch({ type: "generated", report, comparison });
  }, [finish, isCurrent]);

  const fail = useCallback((id: number, e: unknown, title: string, phase: Phase, op?: "check" | "generate") => {
    if (isAbort(e) || !isCurrent(id)) return;
    finish(id);
    const failure = toFailure(e, title);
    const fileStatus: FileStatus | undefined =
      op === undefined ? undefined
      : failure.kind === "rejected" ? "rejected"
      : op === "check" ? "check_failed" : "generate_failed";
    dispatch({ type: "failed", phase, failure, fileStatus });
  }, [finish, isCurrent]);

  const selectFile = useCallback((file: File | null) => {
    cancelInFlight();
    if (file === null) {
      dispatch({ type: "clear_file" });
      return;
    }
    dispatch({ type: "select", file });
    const problem = checkFileLocally(file);
    if (problem) {
      dispatch({
        type: "failed", phase: "selected", origin: "file",
        failure: { kind: "rejected", title: "That file can't be used", message: problem, issues: [], truncated: false, reference: null, retryable: false },
      });
    }
  }, [cancelInFlight]);

  const check = useCallback(() => {
    const { file } = stateRef.current;
    if (!file || inFlight.current || checkFileLocally(file)) return;
    const { id, signal } = begin();
    lastAttempt.current = { kind: "check" };
    dispatch({ type: "busy", phase: "checking", progress: "Sending the file to be checked…", fileStatus: "checking", origin: "file" });
    validateFile(file, file.name, signal)
      .then((preview) => {
        if (!isCurrent(id)) return;
        finish(id);
        dispatch({ type: "checked", preview });
      })
      .catch((e: unknown) => fail(id, e, checkFailureTitle(e), "selected", "check"));
  }, [begin, fail, finish, isCurrent]);

  const generate = useCallback(() => {
    const { file, preview } = stateRef.current;
    if (!file || !preview || inFlight.current) return;
    const { id, signal } = begin();
    lastAttempt.current = { kind: "generate" };
    dispatch({ type: "busy", phase: "generating", progress: "Generating the reports…", fileStatus: "generating", origin: "file" });
    generateReport(file, file.name, "upload", signal)
      .then((report) => installReport(report, null, id))
      .catch((e: unknown) => fail(id, e, "Couldn't generate the reports", "checked", "generate"));
  }, [begin, fail, installReport]);

  const runExample = useCallback((kind: ExampleKind) => {
    if (inFlight.current) return;
    const { id, signal } = begin();
    lastAttempt.current = { kind: "example", example: kind };
    dispatch({
      type: "busy", phase: "generating", origin: "example",
      progress: kind === "marketing" ? "Calculating the original example (1 of 2)…" : "Calculating the example…",
    });

    // The example goes through exactly the path an upload does: the static
    // CSV is fetched and POSTed to /v2/generate. No canned response.
    const runOne = async (which: ExampleKind): Promise<Report> => {
      const spec = EXAMPLE_FILES[which];
      const res = await fetch(`${TEMPLATE_BASE}${spec.path}`, { signal, cache: "no-store" });
      if (!res.ok) throw new ApiError({ status: res.status, code: "example_missing", message: "The example file could not be loaded." });
      return generateReport(await res.blob(), spec.path, spec.source, signal);
    };

    (async () => {
      const original = await runOne("baseline");
      if (kind === "baseline") {
        installReport(original, null, id);
        return;
      }
      if (!isCurrent(id)) { releaseReport(original); return; }
      dispatch({ type: "progress", progress: "Calculating with the $1,000 marketing invoice (2 of 2)…" });
      let revised: Report;
      try {
        revised = await runOne("marketing");
      } catch (e) {
        releaseReport(original);
        throw e;
      }
      installReport(revised, { original, revised }, id);
    })().catch((e: unknown) =>
      fail(id, e, "Couldn't run the example", stateRef.current.file ? "selected" : "idle"));
  }, [begin, fail, installReport, isCurrent]);

  const reset = useCallback(() => {
    cancelInFlight();
    lastAttempt.current = null;
    const prev = stateRef.current;
    for (const old of [prev.active, prev.comparison?.original ?? null, prev.comparison?.revised ?? null]) releaseReport(old);
    dispatch({ type: "reset", sample: getSampleReport() });
  }, [cancelInFlight]);

  const cancel = useCallback(() => {
    if (!inFlight.current) return;
    cancelInFlight();
    dispatch({ type: "cancelled" });
  }, [cancelInFlight]);

  const retry = useCallback(() => {
    const a = lastAttempt.current;
    if (a === null) return;
    if (a.kind === "check") check();
    else if (a.kind === "generate") generate();
    else runExample(a.example);
  }, [check, generate, runExample]);

  const dismissFailure = useCallback(() => dispatch({ type: "dismiss" }), []);

  // Free blobs and cancel work if the provider ever unmounts.
  useEffect(() => () => {
    aborter.current?.abort();
    const s = stateRef.current;
    for (const r of [s.active, s.comparison?.original ?? null, s.comparison?.revised ?? null]) releaseReport(r);
  }, []);

  const actions = useMemo<RunActions>(
    () => ({ editDraft: (draft) => dispatch({ type: "draft", draft }), selectFile, check, generate, runExample, retry, cancel, reset, dismissFailure }),
    [selectFile, check, generate, runExample, retry, cancel, reset, dismissFailure],
  );
  const busy = state.phase === "checking" || state.phase === "generating";
  const value = useMemo<ContextValue>(
    () => ({ report: state.active, state, actions, busy, liveEnabled: LIVE_ENABLED }),
    [state, actions, busy],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
