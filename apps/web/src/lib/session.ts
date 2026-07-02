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

/**
 * Duo Space identity is long-lived (streaks span weeks), so unlike room
 * sessions it lives in localStorage, keyed per space slug.
 */
export interface SpaceIdentity {
  playerId: string;
  name: string;
}

const spaceKey = (slug: string) => `parlor:space:${slug}`;

export function loadSpaceIdentity(slug: string): SpaceIdentity | null {
  try {
    const raw = localStorage.getItem(spaceKey(slug));
    return raw ? (JSON.parse(raw) as SpaceIdentity) : null;
  } catch {
    return null;
  }
}

export function saveSpaceIdentity(slug: string, identity: SpaceIdentity): void {
  localStorage.setItem(spaceKey(slug), JSON.stringify(identity));
  localStorage.setItem('parlor:lastSpace', slug);
}

/** The space this browser most recently joined — reused instead of creating new ones. */
export function loadLastSpace(): string | null {
  return localStorage.getItem('parlor:lastSpace');
}
