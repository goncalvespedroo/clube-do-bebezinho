/** Copy of the Lead sent by the site itself, which ad blockers do not stop. */
export type ServerLeadStatus =
  "sent" | "off" | "invalid_token" | "rejected" | "unreachable" | "limited" | "refused";

const URL_PATH = "/medicao/lead/";

/** Shared by the browser and the server event, so Meta counts the pair only once. */
export function createEventId(): string {
  // Old phones have no randomUUID().
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function leadBody(eventId: string, search: URLSearchParams): URLSearchParams {
  const body = new URLSearchParams({ event_id: eventId });
  const clickId = search.get("fbclid");
  if (clickId) body.set("fbclid", clickId);
  return body;
}

/** A beacon survives the page change and never delays it. */
export function sendServerLead(eventId: string): void {
  const body = leadBody(eventId, new URLSearchParams(location.search));
  try {
    if (navigator.sendBeacon(URL_PATH, body)) return;
  } catch {
    // Some in-app browsers have no beacon.
  }
  fetch(URL_PATH, { method: "POST", body, keepalive: true }).catch(() => undefined);
}

/** Used by the pixel test, which waits for the answer from Meta. */
export async function testServerLead(eventId: string): Promise<ServerLeadStatus> {
  const search = new URLSearchParams(location.search);
  const body = leadBody(eventId, search);
  body.set("test_code", search.get("codigo") ?? "");
  try {
    const response = await fetch(URL_PATH, { method: "POST", body });
    return ((await response.json()) as { status: ServerLeadStatus }).status;
  } catch {
    return "unreachable";
  }
}
