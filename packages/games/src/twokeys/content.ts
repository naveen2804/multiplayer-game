/**
 * Chapter content for Two Keys. Scenes are data — the server session walks
 * them and validates answers; the client renders them per role. Adding
 * Night Two = appending to CHAPTERS (story choices already persist in state).
 *
 * Note: both roles' materials ship in the bundle (it's a cooperative game —
 * peeking only spoils your own fun). The server stays authoritative on progress.
 */

import type { TwoKeysRole } from './types.js';

export interface DialogueLine {
  speaker: TwoKeysRole | 'narrator';
  text: string;
  /** Optional variants keyed by earlier choice/flag; falls back to `text`. */
  variants?: { when: Record<string, string>; text: string }[];
}

export interface FlagSpec {
  shape: 'bar' | 'diamond' | 'disc';
  color: string; // css color
  label: string; // how the codebook refers to it
}

export type Scene =
  | { type: 'dialogue'; lines: DialogueLine[] }
  | {
      type: 'choice';
      id: string;
      chooser: TwoKeysRole;
      prompt: string;
      options: { id: string; text: string }[];
    }
  | {
      type: 'puzzle';
      kind: 'signal';
      /** What the navigator sees hoisted on the harbor mast. */
      mastFlags: FlagSpec[];
      /** The keeper's codebook: description → channel. */
      codebook: { sequence: string; channel: number }[];
      solution: number;
      keeperBrief: string;
      navigatorBrief: string;
    }
  | {
      type: 'puzzle';
      kind: 'dials';
      /** What the navigator's engine is doing. */
      symptoms: { label: string; value: string }[];
      /** The keeper's manual rows. */
      manual: string[];
      dials: string[];
      solution: number[];
      keeperBrief: string;
      navigatorBrief: string;
    }
  | {
      type: 'puzzle';
      kind: 'route';
      /** Buoys in the order the navigator meets them. */
      buoys: { look: string; safe: 'port' | 'starboard' }[];
      /** The keeper's chart notes, deliberately in a scrambled order. */
      chart: string[];
      keeperBrief: string;
      navigatorBrief: string;
    };

export interface Chapter {
  id: string;
  title: string;
  subtitle: string;
  scenes: Scene[];
}

export const CHAPTER_ONE: Chapter = {
  id: 'night-1',
  title: 'Night One',
  subtitle: 'The Storm',
  scenes: [
    {
      type: 'dialogue',
      lines: [
        {
          speaker: 'narrator',
          text: 'The storm came in fast off the western banks. On the rock: a lighthouse, its beam carving the rain. On the water: a small boat called the Petrel, and someone very far from shore.',
        },
        {
          speaker: 'keeper',
          text: 'Petrel, Petrel — this is Wickfern Light. I can see your lantern pitching out there. Do you read me?',
        },
        {
          speaker: 'navigator',
          text: 'Wickfern, this is Petrel. Reading you… mostly. The storm ate my charts and about half my nerve.',
        },
        {
          speaker: 'keeper',
          text: "Then we do it the old way. You're my eyes on the water; I'm your map. The harbormaster broadcasts a safe-water channel on nights like this — my codebook is open in front of me.",
        },
        {
          speaker: 'navigator',
          text: "I can see signal flags on the harbor mast between the swells. I'll describe them — you find our channel.",
        },
      ],
    },
    {
      type: 'puzzle',
      kind: 'signal',
      mastFlags: [
        { shape: 'bar', color: '#1c1c22', label: 'black bar' },
        { shape: 'diamond', color: '#e5484d', label: 'red diamond' },
        { shape: 'disc', color: '#f5d90a', label: 'yellow disc' },
      ],
      codebook: [
        { sequence: 'Red diamond · black bar · red diamond', channel: 31 },
        { sequence: 'Black bar · red diamond · yellow disc', channel: 47 },
        { sequence: 'Yellow disc · yellow disc · black bar', channel: 52 },
        { sequence: 'Red diamond · yellow disc · black bar', channel: 68 },
        { sequence: 'Black bar · black bar · red diamond', channel: 74 },
      ],
      solution: 47,
      keeperBrief:
        'Your codebook lists flag sequences and their radio channels. The Petrel can see the mast — ask what is flying, top to bottom.',
      navigatorBrief:
        'Three flags fly on the harbor mast, top to bottom. Describe them to the Keeper, then tune the radio to the channel they call out.',
    },
    {
      type: 'dialogue',
      lines: [
        {
          speaker: 'keeper',
          text: "Channel's clear. I can hear you properly now — you sound like you're standing right beside me.",
        },
        {
          speaker: 'navigator',
          text: "Don't get used to it. The engine flooded and died two minutes ago. I'm drifting.",
        },
        {
          speaker: 'keeper',
          text: "I have the Petrel's manual right here — your grandfather left a copy at the light, remember? Tell me what she's doing and we'll coax her back together.",
        },
      ],
    },
    {
      type: 'puzzle',
      kind: 'dials',
      symptoms: [
        { label: 'Exhaust smoke', value: 'Black' },
        { label: 'Pressure needle', value: 'Trembling' },
        { label: 'Pilot flame', value: 'Blue' },
      ],
      manual: [
        'If exhaust smoke runs BLACK, set FUEL to 3. If it runs white, set FUEL to 8.',
        'If the pressure needle TREMBLES, set CHOKE to 6. If it holds steady, set CHOKE to 2.',
        'If the pilot flame burns BLUE, set SPARK to 9. If it burns orange, set SPARK to 4.',
      ],
      dials: ['FUEL', 'CHOKE', 'SPARK'],
      solution: [3, 6, 9],
      keeperBrief:
        'Read the manual. The Petrel will tell you her symptoms — call out the right settings.',
      navigatorBrief:
        'Report what the engine is doing, then set the three brass dials to whatever the Keeper reads from the manual.',
    },
    {
      type: 'choice',
      id: 'radio-words',
      chooser: 'keeper',
      prompt: 'The dials click into place. Static hums while the Petrel works the starter. Say something.',
      options: [
        { id: 'light', text: 'I kept the light burning for you. Every night this month.' },
        { id: 'company', text: 'Storms are better with your voice in them.' },
      ],
    },
    {
      type: 'dialogue',
      lines: [
        {
          speaker: 'navigator',
          text: "She's turning over— she's ALIVE. Oh, that is a beautiful sound.",
        },
        {
          speaker: 'keeper',
          text: 'Don\'t celebrate yet. The reef sits between you and the harbor, and the swells are hiding the rocks. My chart shows the safe water past every buoy.',
        },
        {
          speaker: 'navigator',
          text: "Then call the turns, Wickfern. Tonight I trust your voice over my own eyes.",
        },
      ],
    },
    {
      type: 'puzzle',
      kind: 'route',
      buoys: [
        { look: 'Red buoy, tolling bell', safe: 'port' },
        { look: 'Green buoy, shrill whistle', safe: 'starboard' },
        { look: 'Red buoy, shrill whistle', safe: 'starboard' },
        { look: 'Green buoy, tolling bell', safe: 'port' },
        { look: 'Striped buoy, silent', safe: 'port' },
      ],
      chart: [
        'Green with a bell — keep her to PORT.',
        'Striped and silent — PORT, and mind the shallows.',
        'Red with a bell — pass to PORT.',
        'Green with a whistle — STARBOARD side.',
        'Red with a whistle — STARBOARD, tight line.',
      ],
      keeperBrief:
        'Your chart notes cover every buoy on the reef — but not in the order the Petrel will meet them. Listen to what they see and call the side.',
      navigatorBrief:
        'Buoys loom out of the rain one at a time. Describe each to the Keeper and steer the side they call. Wrong turns scrape the hull.',
    },
    {
      type: 'choice',
      id: 'anchorage',
      chooser: 'navigator',
      prompt: 'The reef falls astern. The harbor opens ahead, calm as held breath. Where do you bring her in?',
      options: [
        { id: 'pier', text: 'The old pier — where you can watch me tie off from the gallery.' },
        { id: 'cove', text: 'The hidden cove. Quieter. Just us and the gulls.' },
      ],
    },
    {
      type: 'dialogue',
      lines: [
        {
          speaker: 'narrator',
          text: 'The Petrel slid into still water without a scratch — as if the sea, at the last moment, had changed its mind.',
          variants: [
            {
              when: { hullScraped: 'yes' },
              text: 'The Petrel came in scarred but proud, wearing the reef\'s signature across her hull like a story she would tell forever.',
            },
          ],
        },
        {
          speaker: 'navigator',
          text: 'Tied off at the old pier. Look down from the gallery — I\'m waving.',
          variants: [
            {
              when: { anchorage: 'cove' },
              text: 'Anchored in the cove. You know the path down. Bring the storm lantern.',
            },
          ],
        },
        {
          speaker: 'keeper',
          text: 'I meant it, you know. About the light. It was always for you.',
          variants: [
            {
              when: { 'radio-words': 'company' },
              text: 'Next storm, skip the boat. Just bring your voice up the stairs.',
            },
          ],
        },
        {
          speaker: 'narrator',
          text: 'Dawn found them both where the land meets the water. Night One was over. The light held.',
        },
      ],
    },
  ],
};

export const CHAPTERS: Chapter[] = [CHAPTER_ONE];
