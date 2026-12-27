import { diagram } from './diagram.js';
import { number } from './dom.js';
import { hint } from './hint.js';
import { typeColor } from './kinds.js';

for (const place of document.querySelectorAll('.drawing')) {
  place.style.setProperty('--color', typeColor(place.dataset.type));
  place.append(diagram(place.dataset.type));
}

const { us, before, decades, types } = await (await fetch('../data/trends.json', { cache: 'no-cache' })).json();

for (const place of document.querySelectorAll('.drawing')) {
  const count = types[place.dataset.type] ?? 0;
  place.parentElement.querySelector('h3 small').textContent = `${number(count)} on the map`;
}

for (const place of document.querySelectorAll('[data-us]')) place.textContent = number(us[place.dataset.us]);

/* Every U.S. bridge, by the decade it was built and the decade it went */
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
const key = make('p', 'key');
key.append(make('i', 'built'), 'Built', make('i', 'gone'), 'Gone');
const bars = make('div', 'columns');
for (const [when, label, built, gone] of all) {
  const group = make('button', 'column');
  group.type = 'button';
  const pair = make('span', 'pair');
  for (const [name, amount] of [['built', built], ['gone', gone]]) {
    const bar = make('i', name);
    bar.style.height = `${(amount / top) * 100}%`;
    pair.append(bar);
  }
  group.append(pair, make('span', 'when-built', label));
  hint(group, `${when}: ${number(built)} built, ${number(gone)} gone`);
  bars.append(group);
}
chart.append(key, bars);
chart.hidden = false;
