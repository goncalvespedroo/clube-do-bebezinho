import assert from "node:assert/strict";
import { it } from "node:test";
import { isTrackingCookie } from "../src/scripts/consent.ts";

it("clears only the cookies created by the pixels", () => {
  for (const name of ["_fbp", "_fbc", "_ttp", "_ga", "_ga_ABC1234567"]) {
    assert.ok(isTrackingCookie(name), name);
  }
  for (const name of ["admin_session", "", "my_ga"]) assert.ok(!isTrackingCookie(name), name);
});
