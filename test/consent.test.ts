import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { hasRefusedCookies } from "../src/scripts/consent.ts";

function mockStorage(getItem: (key: string) => string | null) {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem } });
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

it("respects a refusal saved by the old cookie notice", () => {
  mockStorage((key) => (key === "cookie-consent" ? "refused" : null));
  assert.equal(hasRefusedCookies(), true);
});

it("measures new visitors and whoever had accepted", () => {
  for (const saved of [null, "accepted"]) {
    mockStorage(() => saved);
    assert.equal(hasRefusedCookies(), false);
  }
});

it("does not break when the browser blocks the storage", () => {
  mockStorage(() => {
    throw new Error("blocked");
  });
  assert.equal(hasRefusedCookies(), false);
});
