type MetaPixel = (command: "init" | "track", value: string) => void;

interface Window {
  /** Defined by the Meta Pixel snippet, only when a pixel ID is configured. */
  fbq?: MetaPixel;
  _fbq?: MetaPixel;
}
