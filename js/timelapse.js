import { filterBridges, filters, isFiltered } from './bridges.js';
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
const dated = el('p', { className: 'dated' });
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
  dated,
);
panel.setAttribute('aria-label', 'Timelapse');

/** Everything the filters let through that has the years it needs. */
function collect() {
  const wanted = filterBridges({ castles: isFiltered(), gone: true });
  shown = wanted
    .filter(({ built, gone, status }) => built && (status !== GONE || gone))
    .map(bridge => ({ bridge, from: Number(bridge.built), to: bridge.status === GONE ? Number(bridge.gone) : Infinity }))
    .filter(({ from }) => from <= LAST)
    .sort((a, b) => a.from - b.from);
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
  dated.textContent = `${number(shown.length)} of ${number(wanted.length)} bridges have known dates.`;
  drawGraph();
}

function drawGraph() {
  const top = Math.max(1, ...counts.map(({ stand }) => stand));
  const width = counts.length - 1;
  const line = counts.map(({ stand }, x) => `${x} ${(100 - (stand / top) * 94).toFixed(1)}`).join('L');
  const area = `M0 100L${line}L${width} 100Z`;
  graph.setAttribute('viewBox', `0 0 ${width} 100`);
  graph.setAttribute('preserveAspectRatio', 'none');
  graph.setAttribute('aria-hidden', 'true');
  graph.innerHTML = `<clipPath id="so-far"><rect height="100"/></clipPath><path d="${area}"/><path class="past" clip-path="url(#so-far)" d="${area}"/>`;
}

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
  standing.textContent = `${number(stand)} standing`;
  const list = [
    [`Built in the ${decade}s`, number(built)],
    [`Gone in the ${decade}s`, number(went)],
  ];
  if (most && filters.types.size !== 1) list.push(['Most common', `${typeName(most[0])}, ${Math.round((most[1] / stand) * 100)}%`]);
  facts.replaceChildren(
    ...list.map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }))),
  );
  if (Number(range.value) !== now) range.value = now;
  range.setAttribute('aria-valuetext', `${now}, ${number(stand)} standing`);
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

const label = ({ name, built, gone, status }) => `${name}, ${status === GONE ? `${built} to ${gone}` : built}`;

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
