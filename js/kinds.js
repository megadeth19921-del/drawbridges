/** How a bridge moves: its color on the map and a one-line explanation. */
export const TYPES = {
  Bascule: ['#b05cd6', 'One or two hinged leaves tilt up, balanced by a counterweight.'],
  Swing: ['#e05a5a', 'The span turns sideways on a pivot until it lies along the channel.'],
  Lift: ['#2bb3b1', 'The whole span rises straight up and stays level.'],
  'Rolling bascule': ['#8f6bf0', 'The leaf tilts up while rolling back on a curved track.'],
  Retractable: ['#e0882f', 'The span slides back out of the channel.'],
  Pontoon: ['#3fa8c9', 'The deck floats, and a section moves aside to let boats through.'],
  Transporter: ['#5b8cf0', 'Traffic rides across in a gondola hung from a high frame.'],
  Tilt: ['#d65c9e', 'The whole deck tips up on its ends to clear the channel.'],
  Table: ['#5aa83f', 'Rams push the deck straight up from below.'],
  Submersible: ['#3d86c4', 'The deck sinks under water and boats pass over it.'],
  Folding: ['#c9b02f', 'The deck folds up in sections.'],
  Curling: ['#b98350', 'The deck curls up into a ring.'],
  Fan: ['#7f90d6', 'The deck opens in slices like a hand fan.'],
  Rolling: ['#8f6bf0', 'The deck rolls away from the channel.'],
  Antique: [
    '#c3a46b',
    'A castle, fort or town gate drawbridge over a moat or ditch. Not a bridge for boats.',
  ],
  '': ['#8d8798', "I haven't confirmed how it opens yet."],
};

export const WORKING = 0;
export const GONE = 1;
export const NOT_WORKING = 2;
export const NOT_CONFIRMED = 3;
export const LIKELY_WORKING = 4;
export const LIKELY_NOT_WORKING = 5;

/** Does it still open? Indexed by the status number in bridges.json. */
export const STATUSES = [
  { label: 'Working', mark: 'working', text: 'It still opens for boats.' },
  { label: 'Gone', mark: 'gone', text: "It's gone." },
  { label: 'Not working', mark: 'idle', text: "It's still there, but it doesn't open." },
  {
    label: 'Not confirmed',
    mark: 'unknown',
    text: "It's still there, but I don't know if it opens.",
  },
  {
    label: 'Likely working',
    mark: 'likely',
    text: "It looks like it still opens, but I couldn't confirm it.",
  },
  {
    label: 'Likely not working',
    mark: 'likely-idle',
    text: "It's still there and looks like it doesn't open anymore, but I couldn't confirm it.",
  },
];

export const STATUS_ORDER = [WORKING, LIKELY_WORKING, NOT_WORKING, LIKELY_NOT_WORKING, NOT_CONFIRMED, GONE];

export const CARRIES = { r: 'Road', t: 'Railroad', f: 'Foot or bicycle' };

const GONE_COLOR = '#5d5666';
const IDLE_COLOR = '#c9c4cf';
const UNKNOWN_COLOR = '#e6d98c';

export const typeColor = type => TYPES[type][0];
export const typeName = type => type || 'Not confirmed';

export function dotColor({ type, status }) {
  if (status === GONE) return GONE_COLOR;
  if (status === NOT_WORKING || status === LIKELY_NOT_WORKING) return IDLE_COLOR;
  return typeColor(type);
}

/** Bridges without direct proof are drawn as a ring in this color. */
export function ringColor({ type, status }) {
  if (status === LIKELY_NOT_WORKING) return IDLE_COLOR;
  if (status === NOT_CONFIRMED) return UNKNOWN_COLOR;
  return typeColor(type);
}
