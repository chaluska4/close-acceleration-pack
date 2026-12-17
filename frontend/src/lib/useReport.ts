// The hook and shared types for the report state. Kept separate from the
// provider component so React fast refresh stays happy (a component file
// should export only components).

import { createContext, useContext } from "react";
import type { ApiIssue, Preview } from "./api";
import type { Draft } from "./scenario";
import type { Report } from "./report";

export type Phase = "idle" | "selected" | "checking" | "checked" | "generating";

/** Where the selected file stands. "selected" is the only state in which the
 * file is known not to have been sent anywhere. */
export type FileStatus =
  | "selected"
  | "checking"
  | "checked"
  | "rejected"
  | "check_failed"
  | "cancelled"
  | "generating"
  | "generated"
  | "generate_failed";

export interface RunFailure {
  /** rejected = the service read the file and refused it; failed = the
   * attempt did not complete (network, timeout, busy, server error). */
  kind: "rejected" | "failed";
  title: string;
  message: string;
  issues: ApiIssue[];
  truncated: boolean;
  reference: string | null;
  retryable: boolean;
}

export interface ExampleComparison {
  original: Report;
  revised: Report;
}

export interface RunState {
  phase: Phase;
  /** Human-readable progress ("Running the original (1 of 2)…") while busy. */
  progress: string | null;
  file: File | null;
  fileStatus: FileStatus | null;
  preview: Preview | null;
  failure: RunFailure | null;
  draft: Draft | null;
  active: Report;
  comparison: ExampleComparison | null;
  /** What the latest operation concerned: the selected file or a built-in
   * example. Lets each page show only its own progress and failures. */
  origin: "file" | "example" | null;
}

export type ExampleKind = "baseline" | "marketing";

export interface RunActions {
  editDraft: (draft: Draft) => void;
  selectFile: (file: File | null) => void;
  check: () => void;
  generate: () => void;
  runExample: (kind: ExampleKind) => void;
  retry: () => void;
  /** Stop the request in flight and keep whatever report is on screen. */
  cancel: () => void;
  reset: () => void;
  dismissFailure: () => void;
}

export interface ContextValue {
  report: Report;
  state: RunState;
  actions: RunActions;
  busy: boolean;
  liveEnabled: boolean;
}

export const Ctx = createContext<ContextValue | null>(null);


export function useReport(): ContextValue {
  const v = useContext(Ctx);
  if (v === null) throw new Error("useReport must be used inside <ReportProvider>");
  return v;
}
