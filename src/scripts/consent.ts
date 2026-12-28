export type Consent = "accepted" | "refused";

const KEY = "cookie-consent";
const TRACKING_COOKIE = /^(_fbp|_fbc|_ttp|_tt_enable_cookie|_ga.*|ttcsid.*)$/;

/** Private browsing may block the storage: the notice then shows again on the next visit. */
export function readConsent(): Consent | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "accepted" || value === "refused" ? value : null;
  } catch {
    return null;
  }
}

export function saveConsent(consent: Consent): void {
  try {
    localStorage.setItem(KEY, consent);
  } catch {
    // Valid only for this visit.
  }
}

export function isTrackingCookie(name: string): boolean {
  return TRACKING_COOKIE.test(name);
}

/** Pixels save cookies in the widest domain they can, so every level is cleared. */
export function clearTrackingCookies(): void {
  const labels = location.hostname.split(".");
  const domains = labels.map((_, index) => `; domain=.${labels.slice(index).join(".")}`);

  for (const cookie of document.cookie.split("; ")) {
    const name = cookie.split("=")[0] ?? "";
    if (!isTrackingCookie(name)) continue;
    for (const domain of ["", ...domains]) {
      document.cookie = `${name}=; path=/; max-age=0${domain}`;
    }
  }
}
