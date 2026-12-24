/** Time given to the pixel request before the browser leaves the page. */
export const NAVIGATION_DELAY_MS = 300;

export interface LeadClick {
  isPlainClick: boolean;
  preventDefault: () => void;
}

export interface LeadHandlerOptions {
  track: (() => void) | undefined;
  navigate: () => void;
  delay?: (callback: () => void, ms: number) => void;
}

export interface LeadHandler {
  handleClick: (click: LeadClick, options: LeadHandlerOptions) => void;
  reset: () => void;
}

/** Sends one Lead per click. Without a pixel, the native link does the navigation. */
export function createLeadHandler(): LeadHandler {
  let isLeaving = false;

  return {
    handleClick(click, { track, navigate, delay = setTimeout }) {
      if (!track) return;

      // A second tap while the page is leaving must not count as another Lead.
      if (isLeaving && click.isPlainClick) {
        click.preventDefault();
        return;
      }

      if (click.isPlainClick) {
        click.preventDefault();
        isLeaving = true;
        delay(navigate, NAVIGATION_DELAY_MS);
      }

      try {
        track();
      } catch {
        // A broken pixel must never keep the visitor out of the group.
      }
    },
    reset() {
      isLeaving = false;
    },
  };
}
