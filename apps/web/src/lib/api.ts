/**
 * Backend URL. Empty string = same origin as the page: in dev the Vite server
 * proxies /api, /health and /socket.io to the game server (vite.config.ts),
 * so one URL — localhost, LAN IP, or a single ngrok tunnel — carries
 * everything. Set VITE_SERVER_URL only when the backend lives elsewhere
 * (e.g. the production Render deployment).
 */
export const SERVER_URL: string = import.meta.env.VITE_SERVER_URL ?? '';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string
  ) {
    super(code);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SERVER_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string }).error ?? 'UNKNOWN');
  return body as T;
}

export interface SpaceInfo {
  slug: string;
  createdAt: string;
  players: { id: string; name: string; seat: number }[];
}

export interface CloserToday {
  date: string;
  question: string;
  yourAnswer: string | null;
  partnerAnswered: boolean;
  partnerAnswer: string | null;
  streak: number;
}

export interface CloserHistoryDay {
  date: string;
  question: string;
  yours: string;
  partners: string;
}

export const api = {
  createSpace: () => request<{ slug: string }>('/api/spaces', { method: 'POST' }),
  getSpace: (slug: string) => request<SpaceInfo>(`/api/spaces/${slug}`),
  joinSpace: (slug: string, name: string) =>
    request<{ playerId: string; seat: number }>(`/api/spaces/${slug}/join`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  closerToday: (slug: string, playerId: string) =>
    request<CloserToday>(`/api/spaces/${slug}/closer/today?playerId=${playerId}`),
  closerAnswer: (slug: string, playerId: string, text: string) =>
    request<{ ok: true }>(`/api/spaces/${slug}/closer/answer`, {
      method: 'POST',
      body: JSON.stringify({ playerId, text }),
    }),
  closerHistory: (slug: string, playerId: string) =>
    request<{ history: CloserHistoryDay[] }>(
      `/api/spaces/${slug}/closer/history?playerId=${playerId}`
    ),
};
