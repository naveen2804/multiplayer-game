/**
 * Story beats for Two Keys — Night One: The Storm. Beats are dialogue/choice
 * overlays that fire between stretches of free play; the gameplay itself is
 * the island (see world.ts). Adding Night Two = new map + new beats.
 */

import type { TwoKeysRole } from './types.js';

export interface DialogueLine {
  speaker: TwoKeysRole | 'narrator';
  text: string;
  /** Optional variants keyed by earlier choices; first full match wins. */
  variants?: { when: Record<string, string>; text: string }[];
}

export interface Beat {
  id: string;
  lines: DialogueLine[];
  choice?: {
    id: string;
    chooser: TwoKeysRole;
    prompt: string;
    options: { id: string; text: string }[];
  };
}

export const CHAPTER_TITLE = 'Night One';
export const CHAPTER_SUBTITLE = 'The Storm';

export const BEATS: Record<string, Beat> = {
  opening: {
    id: 'opening',
    lines: [
      {
        speaker: 'narrator',
        text: 'The storm drove the Petrel onto the south beach and knocked the great lamp dark. Two figures meet by the wreck, rain loud on the sand.',
      },
      { speaker: 'navigator', text: "Well. She's not sinking anymore. That's the good news." },
      {
        speaker: 'keeper',
        text: 'The bad news is up there — the lamp is out, and there are other boats in that dark. We need to relight it. Tonight.',
      },
      {
        speaker: 'navigator',
        text: 'Then we go together. Storm gate first — it takes two hands. Two cranks, wound at the same time, or it will not budge.',
      },
    ],
  },
  gateOpen: {
    id: 'gateOpen',
    lines: [
      { speaker: 'keeper', text: 'It heard us! Through — before the wind changes its mind.' },
      {
        speaker: 'navigator',
        text: 'The channel ahead floods in storms. Those stepping stones only hold while the old plate is weighed down…',
      },
      {
        speaker: 'keeper',
        text: 'So one of us stands on it while the other crosses, and the lever on the far bank locks the stones for good. Go on — I trust you.',
      },
    ],
  },
  crossed: {
    id: 'crossed',
    lines: [
      { speaker: 'navigator', text: 'Locked! The stones will hold now. Come across — carefully.' },
      {
        speaker: 'keeper',
        text: 'The tower door takes two keys. Mine is in the shed, northwest. The spare washed ashore with your boat, I would bet on it.',
      },
    ],
    choice: {
      id: 'radio-words',
      chooser: 'keeper',
      prompt: 'You catch your breath on the north bank, rain easing for a moment. Say something.',
      options: [
        { id: 'light', text: 'I kept this light burning every night this month. Tonight it gets help.' },
        { id: 'company', text: 'Storms are better company when someone crosses them with you.' },
      ],
    },
  },
  doorOpen: {
    id: 'doorOpen',
    lines: [
      { speaker: 'narrator', text: 'Two keys turn as one. Somewhere in the tower, old machinery remembers what to do — the door grinds open.' },
      {
        speaker: 'keeper',
        text: 'The mechanism is up top. One of us holds the fuel valve open — the other strikes the igniter while it flows. Timing, again.',
      },
      { speaker: 'navigator', text: 'Timing has been kind to us so far. After you.' },
    ],
  },
  lit: {
    id: 'lit',
    lines: [
      {
        speaker: 'narrator',
        text: 'The lamp catches with a sound like a held breath released. Light sweeps out over the reef, the wreck, the whole restless sea.',
      },
      { speaker: 'navigator', text: 'There it is. Every boat out there just found its way home.' },
    ],
    choice: {
      id: 'dawn-spot',
      chooser: 'navigator',
      prompt: 'Dawn is close. Where do you watch it from?',
      options: [
        { id: 'pier', text: 'The old pier — where we can see the Petrel and laugh about it.' },
        { id: 'cove', text: 'The hidden cove. Quieter. Just us and the gulls.' },
      ],
    },
  },
  epilogue: {
    id: 'epilogue',
    lines: [
      {
        speaker: 'keeper',
        text: 'I meant what I said about the light. It was always worth keeping.',
        variants: [
          {
            when: { 'radio-words': 'company' },
            text: 'Next storm, skip the shipwreck. Just come cross it with me.',
          },
        ],
      },
      {
        speaker: 'navigator',
        text: 'The pier, then. Best seats on the island for watching your own wreck.',
        variants: [
          { when: { 'dawn-spot': 'cove' }, text: 'The cove, then. Bring the storm lantern — I know the path down.' },
        ],
      },
      {
        speaker: 'narrator',
        text: 'Dawn found them side by side, the lamp still turning above. Night One was over. The light held.',
      },
    ],
  },
};

/** Which beat fires when each mechanism completes. */
export const BEAT_TRIGGERS = {
  gateOpen: 'gateOpen',
  leverPulled: 'crossed',
  doorOpen: 'doorOpen',
  lampLit: 'lit',
} as const;
