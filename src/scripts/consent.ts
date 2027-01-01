/** Saved by the old cookie notice. The key must not change, or earlier refusals would be lost. */
const KEY = "cookie-consent";

/** The page no longer asks, but whoever refused before stays without any tracking. */
export function hasRefusedCookies(): boolean {
  try {
    return localStorage.getItem(KEY) === "refused";
  } catch {
    // Private browsing may block the storage, so no refusal could have been saved.
    return false;
  }
}
