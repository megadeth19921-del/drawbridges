/** How a bridge moves: its color on the map and a one-line explanation. */
export const TYPES = {
  Bascule: ['#b05cd6', 'Opens like a castle drawbridge. One or two leaves tilt up, and a counterweight does most of the lifting.'],
  Swing: ['#e05a5a', 'Turns sideways on a pivot, so boats can go around it.'],
  Lift: ['#2bb3b1', 'The whole span goes straight up and stays level, usually between two towers.'],
  'Rolling bascule': ['#8f6bf0', 'Tilts up like a bascule, but rolls back on a curved base as it opens, like a rocking chair.'],
  Retractable: ['#e0882f', 'Slides straight back out of the way.'],
  Pontoon: ['#3fa8c9', 'Floats on the water. A section moves aside to let boats through.'],
  Transporter: ['#5b8cf0', 'There is no road deck. Cars and people ride across in a gondola that hangs from a high frame.'],
  Tilt: ['#d65c9e', 'The whole bridge tips over on its ends, which lifts the deck clear of the water.'],
  Table: ['#5aa83f', 'Goes straight up like a lift bridge, but it is pushed from below, so there are no towers.'],
  Submersible: ['#3d86c4', 'Sinks under the water, and boats pass over it.'],
  Folding: ['#c9b02f', 'Folds up in sections.'],
  Curling: ['#b98350', 'Curls up into a ring.'],
  Fan: ['#7f90d6', 'Opens in slices, like a hand fan.'],
  Rolling: ['#8f6bf0', 'Rolls over along its banks until the deck is upside down, high above the water.'],
  Antique: [
    '#c3a46b',
    'A drawbridge at a castle, fort or town gate, over a moat or ditch. Not for boats.',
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
