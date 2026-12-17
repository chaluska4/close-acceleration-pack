import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFailureTitle, FILE_NEEDS_CHANGES, SERVICE_UNAVAILABLE } from "./failure.ts";

// Shaped like api.ts ApiError, without importing it (it reads import.meta.env).
const apiError = (status: number, code: string) => Object.assign(new Error(code), { name: "ApiError", status, code });

test("an unreachable report service is not blamed on the file", () => {
  assert.equal(checkFailureTitle(apiError(0, "network")), SERVICE_UNAVAILABLE);
  assert.equal(checkFailureTitle(apiError(0, "timeout")), SERVICE_UNAVAILABLE);
  assert.equal(SERVICE_UNAVAILABLE, "Report service unavailable");
});

test("files the service read and refused keep the existing heading", () => {
  for (const [status, code] of [[422, "invalid_data"], [415, "unsupported_file"], [413, "file_too_large"], [400, "bad_request"]] as const)
    assert.equal(checkFailureTitle(apiError(status, code)), FILE_NEEDS_CHANGES, `${status} ${code}`);
  assert.equal(FILE_NEEDS_CHANGES, "The file needs changes");
});

test("anything that is not a transport failure keeps the existing heading", () => {
  for (const e of [apiError(429, "rate_limited"), apiError(503, "busy"), apiError(0, "other"), new Error("x"), null, undefined, "network"])
    assert.equal(checkFailureTitle(e), FILE_NEEDS_CHANGES);
});
