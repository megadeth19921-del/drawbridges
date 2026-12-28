import { filterBridges, filters } from './bridges.js';
import { byId, el, icon, number, press } from './dom.js';
import { GONE, typeColor, typeName } from './kinds.js';

/* The map over time: every bridge appears in the year it was built and fades in the year it went. */
const FIRST = 1800;
const LAST = new Date().getFullYear();
const PACE = 6; // years a second at normal speed
const SPEEDS = [
  ['0.5x', 0.5],
  ['1x', 1],
  ['3x', 3],
];
const FLASH = 0.6; // seconds that a new bridge stands out, and that a lost one takes to fade
const GONE_COLOR = '#8d8798';
const SIZES = [
  [1, 2.3],
  [4, 3.4],
  [8, 5.5],
  [13, 8.5],
  [17, 12],
];

let map = null;
let shown = []; // { bridge, from, to, x, y }
let counts = []; // for each year how many stood, were built and went
let estimating = true; // count the bridges without a known year too
let rough = false; // are there estimates in the counts
let peak = null; // the year with the most bridges, if there are fewer now
let year = FIRST;
let speed = 1;
let playing = false;
let lastFrame = 0;
let onRest = () => {};
let onStop = () => {};

const button = el('button', { className: 'main', onclick: () => (playing ? pause() : play()) });
const when = el('b');
const standing = el('span');
const facts = el('dl');
const note = el('p', { className: 'note' });
const graph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const range = el('input', { type: 'range', min: FIRST, max: LAST, step: 1 });
range.setAttribute('aria-label', 'Year');
const speeds = el(
  'div',
  { className: 'speeds', role: 'group', ariaLabel: 'Speed' },
  ...SPEEDS.map(([label, value]) => {
    const choice = el('button', {
      textContent: label,
      onclick() {
        speed = value;
        [...speeds.children].forEach(other => press(other, other === choice));
      },
    });
    press(choice, value === speed);
    return choice;
  }),
);
const ticks = el(
  'div',
  { className: 'ticks', ariaHidden: 'true' },
  ...[FIRST, 1850, 1900, 1950, 2000, LAST].map(tick => {
    const mark = el('span', { textContent: tick });
    mark.style.left = `${((tick - FIRST) / (LAST - FIRST)) * 100}%`;
    return mark;
  }),
);
const closeButton = el('button', { className: 'close', title: 'Close', onclick: () => stop() }, icon('close'));
closeButton.setAttribute('aria-label', 'Close the timelapse');
const panel = el(
  'section',
  { id: 'timelapse' },
  button,
  el('div', { className: 'when' }, when, standing),
  el('div', { className: 'track' }, graph, range, ticks),
  speeds,
  closeButton,
  facts,
  note,
);
panel.setAttribute('aria-label', 'Timelapse');

/** Everything the filters let through, with estimates for the years nobody knows. */
function collect() {
  const wanted = filterBridges({ castles: filters.types.has('Antique'), gone: true });
  const all = wanted.map(bridge => {
    const { built, gone, status, estimate } = bridge;
    const known = built && (status !== GONE || gone);
    return {
      bridge,
      known,
      from: Number(known ? built : estimate?.from),
      to: status === GONE ? Number(known ? gone : estimate?.to) : Infinity,
    };
  });
  const unknown = all.filter(({ known }) => !known).length;
  shown = all
    .filter(({ known, from }) => (known || estimating) && from <= LAST)
    .sort((a, b) => a.from - b.from);
  rough = estimating && unknown > 0;
  counts = Array.from({ length: LAST - FIRST + 1 }, () => ({ stand: 0, built: 0, went: 0 }));
  let stand = 0;
  for (const { from, to } of shown) {
    if (from < FIRST) stand += 1;
    else counts[from - FIRST].built += 1;
    if (to < FIRST) stand -= 1;
    else if (to <= LAST) counts[to - FIRST].went += 1;
  }
  for (const count of counts) {
    stand += count.built - count.went;
    count.stand = stand;
  }
  const highest = counts.reduce((best, { stand }, at) => (stand > counts[best].stand ? at : best), 0);
  // Lost bridges are often missing from the records, so a line that still goes up proves nothing. One that went down does.
  peak = FIRST + highest <= LAST - 5 && counts[highest].stand >= 20 ? FIRST + highest : null;
  explain(wanted, unknown);
  drawGraph();
}

function explain(wanted, unknown) {
  const texts = [];
  if (unknown && estimating) {
    texts.push(
      `${number(unknown)} of ${number(wanted.length)} have no known date, so I estimated those from similar bridges in the same area.`,
    );
  } else if (unknown) texts.push(`Only the ${number(wanted.length - unknown)} with known dates.`);
  if (wanted.some(({ country }) => country !== 'United States')) {
    texts.push("Outside the US, most bridges that are gone aren't on record, so the real numbers for earlier years are higher.");
  }
  note.replaceChildren(texts.join(' '), ' ');
  if (unknown) {
    note.append(
      el('button', {
        textContent: estimating ? 'Known dates only' : 'Show all',
        onclick() {
          estimating = !estimating;
          refresh();
          onRest();
        },
      }),
    );
  }
  note.append(el('a', { href: 'history/', textContent: 'History' }));
}

function drawGraph() {
  const top = Math.max(1, ...counts.map(({ stand }) => stand));
  const width = counts.length - 1;
  const line = counts.map(({ stand }, x) => `${x} ${(100 - (stand / top) * 94).toFixed(1)}`).join('L');
  const area = `M0 100L${line}L${width} 100Z`;
  graph.setAttribute('viewBox', `0 0 ${width} 100`);
  graph.setAttribute('preserveAspectRatio', 'none');
  graph.setAttribute('aria-hidden', 'true');
  graph.innerHTML = `<clipPath id="so-far"><rect height="100"/></clipPath><path d="${area}"/><path class="past" clip-path="url(#so-far)" d="${area}"/>${peak ? `<line x1="${peak - FIRST}" x2="${peak - FIRST}" y1="0" y2="100"/>` : ''}`;
}

/** Counts with estimates in them are rounded. */
const count = amount => number(rough && amount >= 100 ? Math.round(amount / 10) * 10 : amount);
const change = by => (by ? `${by > 0 ? 'Up' : 'Down'} ${count(Math.abs(by))}` : 'No change');

const stands = ({ from, to }, at) => from <= at && to > at;

/** The words and numbers under the map. */
function write() {
  const now = Math.floor(year);
  const { stand } = counts[now - FIRST];
  const decade = Math.floor(now / 10) * 10;
  let built = 0;
  let went = 0;
  for (let y = decade; y <= now; y++) {
    built += counts[y - FIRST].built;
    went += counts[y - FIRST].went;
  }
  const byType = new Map();
  for (const one of shown) {
    if (one.from > now) break;
    if (stands(one, now)) byType.set(one.bridge.type, (byType.get(one.bridge.type) ?? 0) + 1);
  }
  const [most] = [...byType].filter(([type]) => type).sort((a, b) => b[1] - a[1]);
  when.textContent = now;
  const exact = !rough || now === LAST;
  standing.textContent = exact ? `${number(stand)} standing` : `About ${count(stand)} standing`;
  const list = [
    [`Built in the ${decade}s`, count(built)],
    [`Gone in the ${decade}s`, count(went)],
  ];
  if (now >= FIRST + 10) list.push([`Since ${now - 10}`, change(stand - counts[now - 10 - FIRST].stand)]);
  if (peak && now >= peak) list.push(['Most ever', `${count(counts[peak - FIRST].stand)} in ${peak}`]);
  if (most && filters.types.size !== 1) list.push(['Most common', `${typeName(most[0])}, ${Math.round((most[1] / stand) * 100)}%`]);
  facts.replaceChildren(
    ...list.map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }))),
  );
  if (Number(range.value) !== now) range.value = now;
  range.setAttribute('aria-valuetext', `${now}, ${standing.textContent}`);
  graph.querySelector('rect').setAttribute('width', Math.max(0.01, year - FIRST));
  range.style.setProperty('--at', (year - FIRST) / (LAST - FIRST));
}

const size = zoom => {
  const next = SIZES.findIndex(([at]) => at >= zoom);
  if (next < 1) return next ? SIZES.at(-1)[1] : SIZES[0][1];
  const [[z0, r0], [z1, r1]] = [SIZES[next - 1], SIZES[next]];
  return r0 + ((r1 - r0) * (zoom - z0)) / (z1 - z0);
};

/** Draws the bridges of the current year on top of the map. */
function draw({ context, width, height, zoom, place }) {
  const radius = size(zoom);
  const window = Math.max(1, FLASH * PACE * speed);
  const at = playing ? year : Math.floor(year);
  const flashes = [];
  const byColor = new Map();
  for (const one of shown) {
    one.x = null;
    if (one.from > at) break;
    const since = at - one.to;
    if (since >= (playing ? window : 0)) continue;
    const spot = place(one.bridge);
    if (spot.x < -20 || spot.y < -20 || spot.x > width + 20 || spot.y > height + 20) continue;
    one.x = spot.x;
    one.y = spot.y;
    if (since >= 0) {
      flashes.push([one, GONE_COLOR, radius, 1 - since / window]);
      continue;
    }
    const color = typeColor(one.bridge.type);
    if (!byColor.has(color)) byColor.set(color, []);
    byColor.get(color).push(one);
    const age = at - one.from;
    if (playing ? age < window && one.from >= FIRST : age < 1 && one.from >= FIRST) flashes.push([one, '#ffffff', radius * (playing ? 3.2 - 2.2 * (age / window) : 1.9), playing ? 1 - age / window : 1, true]);
  }
  for (const [color, list] of byColor) {
    context.beginPath();
    for (const { x, y } of list) {
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, 7);
    }
    context.fillStyle = color;
    context.fill();
    if (zoom > 6) {
      context.strokeStyle = '#0f0d12';
      context.lineWidth = 1.2;
      context.stroke();
    }
  }
  for (const [{ x, y }, color, reach, strength, ring] of flashes) {
    context.globalAlpha = Math.max(0, strength);
    context.beginPath();
    context.arc(x, y, reach, 0, 7);
    if (ring) {
      context.strokeStyle = color;
      context.lineWidth = 1.4;
      context.stroke();
    } else {
      context.fillStyle = color;
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

function pick(point, reach) {
  let nearest = null;
  let shortest = reach + size(map.zoom());
  for (const { bridge, x, y } of shown) {
    if (x === null || x === undefined) continue;
    const distance = Math.hypot(x - point.x, y - point.y);
    if (distance < shortest) [nearest, shortest] = [bridge, distance];
  }
  return nearest;
}

function label({ name, built, gone, status }) {
  if (status !== GONE) return `${name}, ${built || 'year not known'}`;
  return `${name}, ${built || gone ? `${built || 'not known'} to ${gone || 'not known'}` : 'years not known'}`;
}

function frame(time) {
  if (!playing) return;
  year += (Math.max(0, Math.min(100, time - lastFrame)) / 1000) * PACE * speed;
  lastFrame = time;
  if (year >= LAST) {
    year = LAST;
    write();
    pause();
    return;
  }
  write();
  map.paint();
  requestAnimationFrame(frame);
}

function face() {
  const name = playing ? 'Pause' : year >= LAST ? 'Play again' : 'Play';
  button.replaceChildren(icon(playing ? 'pause' : 'play'));
  button.title = name;
  button.setAttribute('aria-label', name);
}

function play() {
  if (year >= LAST) year = FIRST;
  playing = true;
  lastFrame = performance.now();
  face();
  requestAnimationFrame(frame);
}

export function pause() {
  playing = false;
  if (!panel.isConnected) return;
  face();
  map.paint();
  onRest();
}

range.addEventListener('input', () => {
  playing = false;
  year = Number(range.value);
  face();
  write();
  map.paint();
});
range.addEventListener('change', () => onRest());

const onKey = event => {
  if (event.key !== ' ' || event.target.closest?.('button, input:not([type=range]), select, a, dialog')) return;
  event.preventDefault();
  playing ? pause() : play();
};

/* The other things at the foot of the map move up to make room. */
const watcher = new ResizeObserver(() => byId('map').style.setProperty('--timelapse', `${panel.offsetHeight}px`));

/** The bridges that stood in the year on screen. */
export const standingNow = () => shown.filter(one => stands(one, Math.floor(year))).map(({ bridge }) => bridge);
export const isPlaying = () => playing;

/** Called when the filters change. */
export function refresh() {
  collect();
  write();
  map.paint();
}

export function start(theMap, { onRest: rest, onStop: stopped }) {
  map = theMap;
  onRest = rest;
  onStop = stopped;
  year = FIRST;
  byId('map').append(panel);
  byId('map').classList.add('in-time');
  watcher.observe(panel);
  map.overlay({ draw, pick, label });
  collect();
  write();
  face();
  addEventListener('keydown', onKey);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    year = LAST;
    write();
    map.paint();
  } else play();
}

export function stop() {
  if (!panel.isConnected) return;
  playing = false;
  removeEventListener('keydown', onKey);
  watcher.disconnect();
  panel.remove();
  byId('map').classList.remove('in-time');
  map.overlay(null);
  onStop();
}
