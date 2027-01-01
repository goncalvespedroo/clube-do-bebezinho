/** Time given to the pixel request before the browser leaves the page. */
export const NAVIGATION_DELAY_MS = 300;
/** On a slow network the pixel may still be loading: the visitor never waits more than this. */
export const MAX_NAVIGATION_DELAY_MS = 1000;

export interface LeadClick {
  isPlainClick: boolean;
  preventDefault: () => void;
}

export interface LeadHandlerOptions {
  /** May return a promise that ends when the pixels are able to send. */
  track: (() => unknown) | undefined;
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
      }

      let hasLeft = !click.isPlainClick;
      const leave = () => {
        if (hasLeft) return;
        hasLeft = true;
        navigate();
      };
      const leaveSoon = () => {
        delay(leave, NAVIGATION_DELAY_MS);
      };

      // A broken pixel must never keep the visitor out of the group.
      delay(leave, MAX_NAVIGATION_DELAY_MS);
      try {
        Promise.resolve(track()).then(leaveSoon, leaveSoon);
      } catch {
        leaveSoon();
      }
    },
    reset() {
      isLeaving = false;
    },
  };
}
