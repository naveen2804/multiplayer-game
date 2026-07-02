/**
 * Per-tab identity for a room, so a refresh reclaims the same seat while two
 * tabs in the same browser can still be two different players (handy for
 * local testing). sessionStorage is intentionally per-tab.
 */
export interface RoomSession {
  playerId: string;
  name: string;
}

const key = (code: string) => `parlor:room:${code.toUpperCase()}`;

export function loadSession(code: string): RoomSession | null {
  try {
    const raw = sessionStorage.getItem(key(code));
    return raw ? (JSON.parse(raw) as RoomSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(code: string, session: RoomSession): void {
  sessionStorage.setItem(key(code), JSON.stringify(session));
}

export function clearSession(code: string): void {
  sessionStorage.removeItem(key(code));
}

/** Remember the last display name across rooms as a convenience default. */
export function loadLastName(): string {
  return localStorage.getItem('parlor:lastName') ?? '';
}

export function saveLastName(name: string): void {
  localStorage.setItem('parlor:lastName', name);
}
