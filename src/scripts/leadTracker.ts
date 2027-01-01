export interface LeadTracker {
  /** undefined when there is nothing to measure: the button is then a plain link. */
  track: (() => unknown) | undefined;
  /** True only in the pixel test, so its result stays on screen. */
  staysOnPage: boolean;
}

let current: LeadTracker = { track: undefined, staysOnPage: false };

export function setLeadTracker(track: LeadTracker["track"], { staysOnPage = false } = {}): void {
  current = { track, staysOnPage };
}

export function leadTracker(): LeadTracker {
  return current;
}
