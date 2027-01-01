interface MetaPixel {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: MetaPixel;
  loaded: boolean;
  version: string;
}

interface TikTokPixel extends Array<unknown> {
  [method: string]: unknown;
  methods: string[];
  setAndDefer: (target: TikTokPixel, method: string) => void;
  instance: (id: string) => TikTokPixel;
  page: () => void;
  track: (event: string) => void;
  _i: Record<string, TikTokPixel>;
  _t: Record<string, number>;
  _o: Record<string, object>;
  _u: string;
}

/** Defined by scripts/pixels.ts, only for the platforms turned on in the panel. */
interface Window {
  /** Defined by JoinButton: gives back a tap made before the scripts were ready. */
  releaseEarlyTap?: () => void;
  fbq?: MetaPixel;
  _fbq?: MetaPixel;
  ttq?: TikTokPixel;
  TiktokAnalyticsObject?: string;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
}
