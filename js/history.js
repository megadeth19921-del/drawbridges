import { diagram } from './diagram.js';
import { number } from './dom.js';
import { hint } from './hint.js';
import { typeColor } from './kinds.js';

for (const place of document.querySelectorAll('.drawing')) {
  place.style.setProperty('--color', typeColor(place.dataset.type));
  place.append(diagram(place.dataset.type));
}

const { us, before, decades, types, stood } = await (await fetch('../data/trends.json', { cache: 'no-cache' })).json();

for (const place of document.querySelectorAll('.drawing')) {
  const count = types[place.dataset.type] ?? 0;
  place.parentElement.querySelector('h3 small').textContent = `${number(count)} on the map`;
}

for (const place of document.querySelectorAll('[data-us]')) place.textContent = number(us[place.dataset.us]);

/* How many stood each year, above every U.S. bridge by the decade it was built and the decade it went */
const chart = document.getElementById('chart');
const make = (name, className, text = '') => {
  const node = document.createElement(name);
  node.className = className;
  node.textContent = text;
  return node;
};
const all = [
  ['Before 1850', '<1850', ...before],
  ...decades.map(([decade, built, gone]) => [`${decade}s`, `${decade}s`, built, gone]),
];
const top = Math.max(...all.flatMap(([, , built, gone]) => [built, gone]));
const key = (...parts) => {
  const line = make('p', 'key');
  line.append(...parts);
  return line;
};

/* The line shares its columns with the bars: the first is before 1850, then one for each decade */
const peak = stood.reduce((most, year) => (year[1] > most[1] ? year : most));
const now = stood.at(-1);
const across = (year) => 1 + (year - 1850) / 10;
const down = (count) => 1 - count / peak[1];
const path = stood.map(([year, count]) => `${across(year)},${down(count)}`).join(' ');
const svg = (name, attributes) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, value);
  return node;
};
const plot = svg('svg', { viewBox: `0 0 ${all.length} 1`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
plot.append(
  svg('polygon', { points: `${across(1850)},1 ${path} ${across(now[0])},1` }),
  svg('polyline', { points: path }),
);
const standing = make('div', 'stood');
const label = (name, [year, count], text) => {
  const node = make('span', name, text);
  node.style.left = `${(across(year) / all.length) * 100}%`;
  node.style.top = `${down(count) * 100}%`;
  return node;
};
standing.append(
  plot,
  label('peak', peak, `${number(peak[1])} in ${peak[0]}`),
  label('now', now, `${number(now[1])} now`),
);

const bars = make('div', 'columns');
let left = 0;
for (const [when, short, built, gone] of all) {
  left += built - gone;
  const group = make('button', 'column');
  group.type = 'button';
  const pair = make('span', 'pair');
  for (const [name, amount] of [['built', built], ['gone', gone]]) {
    const bar = make('i', name);
    bar.style.height = `${(amount / top) * 100}%`;
    pair.append(bar);
  }
  group.append(pair, make('span', 'when-built', short));
  hint(group, `${when}: ${number(built)} built, ${number(gone)} gone, ${number(left)} standing${when === all.at(-1)[0] ? ' now' : ' at the end'}`);
  bars.append(group);
}
chart.append(
  key(make('i', 'line'), 'Still standing'),
  standing,
  key(make('i', 'built'), 'Built in that decade', make('i', 'gone'), 'Gone in that decade'),
  bars,
);
chart.hidden = false;
