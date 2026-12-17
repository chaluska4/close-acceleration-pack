// Heading for a failed file check. A check can fail because the report
// service refused the file (it answered: show the file heading and its
// issues) or because no answer arrived at all (network failure or timeout,
// reported by api.ts as status 0). The second is not the file's fault.
// Duck-typed on purpose: importing ApiError would pull in import.meta.env,
// which the node test runner does not provide.

export const FILE_NEEDS_CHANGES = "The file needs changes";
export const SERVICE_UNAVAILABLE = "Report service unavailable";

export function isConnectivityFailure(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const { status, code } = e as { status?: unknown; code?: unknown };
  return status === 0 && (code === "network" || code === "timeout");
}

export function checkFailureTitle(e: unknown): string {
  return isConnectivityFailure(e) ? SERVICE_UNAVAILABLE : FILE_NEEDS_CHANGES;
}
