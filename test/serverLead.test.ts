import assert from "node:assert/strict";
import { it } from "node:test";
import { createEventId } from "../src/scripts/serverLead.ts";

it("creates a different ID for each click, in the format the server accepts", () => {
  const ids = new Set(Array.from({ length: 100 }, createEventId));
  assert.equal(ids.size, 100);
  for (const id of ids) assert.match(id, /^[a-f0-9]{32}$/);
});
