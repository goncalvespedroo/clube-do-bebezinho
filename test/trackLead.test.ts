import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLeadHandler,
  MAX_NAVIGATION_DELAY_MS,
  NAVIGATION_DELAY_MS,
} from "../src/scripts/trackLead.ts";

function setup({
  isPlainClick = true,
  track = true as boolean | "broken" | "rejected" | "loading",
} = {}) {
  const events: string[] = [];
  const pending: { callback: () => void; ms: number }[] = [];
  const handler = createLeadHandler();
  const click = () => {
    handler.handleClick(
      { isPlainClick, preventDefault: () => events.push("prevented") },
      {
        track: track
          ? () => {
              if (track === "broken") throw new Error("pixel failed");
              events.push("lead");
              if (track === "rejected") return Promise.reject(new Error("pixel failed"));
              if (track === "loading") return new Promise(() => undefined);
              return undefined;
            }
          : undefined,
        navigate: () => events.push("navigated"),
        delay: (callback, ms) => pending.push({ callback, ms }),
      },
    );
  };
  return { events, pending, handler, click };
}

describe("join button", () => {
  it("sends Lead and leaves once, after the delay", async () => {
    const { events, pending, click } = setup();
    click();
    await Promise.resolve();
    assert.deepEqual(events, ["prevented", "lead"]);
    assert.deepEqual(
      pending.map(({ ms }) => ms),
      [MAX_NAVIGATION_DELAY_MS, NAVIGATION_DELAY_MS],
    );
    for (const { callback } of pending) callback();
    assert.deepEqual(events, ["prevented", "lead", "navigated"]);
  });

  it("does not wait forever for a pixel that is still loading", async () => {
    const { events, pending, click } = setup({ track: "loading" });
    click();
    await Promise.resolve();
    assert.deepEqual(
      pending.map(({ ms }) => ms),
      [MAX_NAVIGATION_DELAY_MS],
    );
    pending[0]?.callback();
    assert.equal(events.at(-1), "navigated");
  });

  it("counts a double tap as one Lead, and a new visit as another", () => {
    const { events, handler, click } = setup();
    click();
    click();
    assert.equal(events.filter((event) => event === "lead").length, 1);
    handler.reset();
    click();
    assert.equal(events.filter((event) => event === "lead").length, 2);
  });

  it("lets the native link work without a pixel", () => {
    const { events, click } = setup({ track: false });
    click();
    assert.deepEqual(events, []);
  });

  it("still navigates when the pixel fails", async () => {
    for (const track of ["broken", "rejected"] as const) {
      const { events, pending, click } = setup({ track });
      click();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(pending.at(-1)?.ms, NAVIGATION_DELAY_MS, track);
      pending.at(-1)?.callback();
      assert.equal(events.at(-1), "navigated", track);
    }
  });

  it("keeps opening in a new tab with a modifier key", () => {
    const { events, pending, click } = setup({ isPlainClick: false });
    click();
    for (const { callback } of pending) callback();
    assert.deepEqual(events, ["lead"]);
  });
});
