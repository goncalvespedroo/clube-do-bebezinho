import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLeadHandler, NAVIGATION_DELAY_MS } from "../src/scripts/trackLead.ts";

function setup({ isPlainClick = true, track = true as boolean | "broken" } = {}) {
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
  it("sends Lead and leaves only after the delay", () => {
    const { events, pending, click } = setup();
    click();
    assert.deepEqual(events, ["prevented", "lead"]);
    assert.equal(pending[0]?.ms, NAVIGATION_DELAY_MS);
    pending[0].callback();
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

  it("still navigates when the pixel throws", () => {
    const { pending, click } = setup({ track: "broken" });
    click();
    assert.equal(pending.length, 1);
  });

  it("keeps opening in a new tab with a modifier key", () => {
    const { events, pending, click } = setup({ isPlainClick: false });
    click();
    assert.deepEqual(events, ["lead"]);
    assert.equal(pending.length, 0);
  });
});
