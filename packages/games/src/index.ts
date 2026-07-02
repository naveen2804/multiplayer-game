import type { GameManifest } from '@parlor/shared';

/**
 * The game registry. The platform core (server room manager, web lobby)
 * only ever reads manifests from here — it never knows game rules.
 * Adding a game = add a manifest here + a server handler + a client component.
 */
export const GAMES: GameManifest[] = [
  {
    id: 'mindmeld',
    name: 'Mindmeld',
    tagline: 'Say the same thing. At the same time.',
    description:
      'A prompt appears for everyone. Type your answer in secret before the timer runs out — then reveal together. Match your partner and score. Inspired by the game you already play out loud.',
    mode: 'realtime',
    minPlayers: 2,
    maxPlayers: 2,
    tags: ['couple-friendly', 'party', 'quick'],
    availability: 'available',
    hue: 8,
  },
  {
    id: 'twokeys',
    name: 'Two Keys',
    tagline: 'Two places. One way home.',
    description:
      'A storm, a lighthouse, and a little boat called the Petrel. One of you keeps the light and holds the charts; the other is out on the water and sees what the sea shows. You can only get home by talking. A story in chapters — your choices are remembered.',
    mode: 'realtime',
    minPlayers: 2,
    maxPlayers: 2,
    tags: ['couple-friendly', 'creative', 'deep'],
    availability: 'available',
    hue: 195,
  },
  {
    id: 'closer',
    name: 'Closer',
    tagline: 'One question a day. Both of you.',
    description:
      'Every day, one question — from playful to deep. Answer whenever you have a moment; the answers unlock only once you both have. Keep the streak alive and build a little archive of the two of you.',
    mode: 'async',
    minPlayers: 2,
    maxPlayers: 2,
    tags: ['couple-friendly', 'deep'],
    availability: 'available',
    hue: 258,
  },
];

export function getGame(id: string): GameManifest | undefined {
  return GAMES.find((g) => g.id === id);
}
