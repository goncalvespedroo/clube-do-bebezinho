export type Platform = "meta" | "tiktok" | "google";
/** Only the platforms turned on in the panel, with their IDs. */
export type PixelIds = Partial<Record<Platform, string>>;
export type PixelEvent = "loaded" | "blocked" | "visit" | "lead";
export type PixelListener = (platform: Platform, event: PixelEvent) => void;

interface Pixel {
  /** Installs the vendor queue, sends the visit and returns the script to download. */
  start: (id: string) => string;
  lead: (eventId: string) => void;
}

/* The queues below follow the snippets published by each vendor, which expect `arguments`. */
/* eslint-disable prefer-rest-params, prefer-spread */
const pixels: Record<Platform, Pixel> = {
  meta: {
    start(id) {
      const fbq: MetaPixel = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments as unknown as unknown[]);
        else fbq.queue.push(arguments);
      };
      fbq.queue = [];
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = "2.0";
      window.fbq = window._fbq = fbq;
      fbq("init", id);
      fbq("track", "PageView");
      return "https://connect.facebook.net/en_US/fbevents.js";
    },
    lead(eventId) {
      window.fbq?.("track", "Lead", {}, { eventID: eventId });
    },
  },
  tiktok: {
    start(id) {
      const url = "https://analytics.tiktok.com/i18n/pixel/events.js";
      const queue = [] as unknown as TikTokPixel;
      queue.methods =
        "page track identify instances debug on off once ready alias group enableCookie disableCookie holdConsent revokeConsent grantConsent".split(
          " ",
        );
      queue.setAndDefer = (target, method) => {
        target[method] = (...args: unknown[]) => {
          target.push([method, ...args]);
        };
      };
      for (const method of queue.methods) queue.setAndDefer(queue, method);
      queue.instance = (name) => {
        const instance = (queue._i[name] ?? []) as TikTokPixel;
        for (const method of queue.methods) queue.setAndDefer(instance, method);
        return instance;
      };
      const own = [] as unknown as TikTokPixel;
      own._u = url;
      queue._i = { [id]: own };
      queue._t = { [id]: Date.now() };
      queue._o = { [id]: {} };
      window.TiktokAnalyticsObject = "ttq";
      window.ttq = queue;
      queue.page();
      return `${url}?sdkid=${encodeURIComponent(id)}&lib=ttq`;
    },
    lead() {
      window.ttq?.track("Lead");
    },
  },
  google: {
    start(id) {
      const layer = (window.dataLayer ??= []);
      window.gtag = function () {
        layer.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", id);
      return `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    },
    lead() {
      window.gtag?.("event", "generate_lead");
    },
  },
};
/* eslint-enable prefer-rest-params, prefer-spread */

const platforms = Object.keys(pixels) as Platform[];

export function activePlatforms(ids: PixelIds): Platform[] {
  return platforms.filter((platform) => ids[platform]);
}

/** Null when the IDs could not be read: a page without PHP or a network error. */
export async function fetchPixelIds(): Promise<PixelIds | null> {
  try {
    const response = await fetch("/medicao/", { cache: "no-store" });
    const data: unknown = response.ok ? await response.json() : null;
    return typeof data === "object" && data !== null ? data : null;
  } catch {
    return null;
  }
}

/**
 * Starts every pixel and returns the function that sends the Lead to all of them.
 * Its promise ends when every script has loaded or failed: until then the Lead is only queued.
 */
export function startPixels(
  ids: PixelIds,
  notify: PixelListener = () => undefined,
): (eventId: string) => Promise<unknown> {
  const scripts: Promise<void>[] = [];
  /** One broken pixel must not stop the others. */
  const forEachPixel = (event: PixelEvent, action: (platform: Platform) => void) => {
    for (const platform of activePlatforms(ids)) {
      try {
        action(platform);
        notify(platform, event);
      } catch (error) {
        console.error(`[pixels] ${platform}`, error);
      }
    }
  };

  forEachPixel("visit", (platform) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = pixels[platform].start(ids[platform] ?? "");
    scripts.push(
      new Promise((resolve) => {
        script.addEventListener("load", () => {
          notify(platform, "loaded");
          resolve();
        });
        script.addEventListener("error", () => {
          notify(platform, "blocked");
          resolve();
        });
      }),
    );
    document.head.append(script);
  });

  return (eventId) => {
    forEachPixel("lead", (platform) => {
      pixels[platform].lead(eventId);
    });
    return Promise.all(scripts);
  };
}
