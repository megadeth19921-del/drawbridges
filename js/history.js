import { diagram } from './diagram.js';
import { number } from './dom.js';
import { hint } from './hint.js';
import { typeColor } from './kinds.js';

for (const place of document.querySelectorAll('.drawing')) {
  place.style.setProperty('--color', typeColor(place.dataset.type));
  place.append(diagram(place.dataset.type));
}

const { decades, types } = await (await fetch('../data/trends.json', { cache: 'no-cache' })).json();

for (const place of document.querySelectorAll('.drawing')) {
  const count = types[place.dataset.type] ?? 0;
  place.parentElement.querySelector('h3 small').textContent = `${number(count)} on the map`;
}

/* U.S. bridges built and gone in each full decade */
const chart = document.getElementById('chart');
const make = (name, className, text = '') => {
  const node = document.createElement(name);
  node.className = className;
  node.textContent = text;
  return node;
};
const full = decades.filter(([decade]) => decade + 9 < new Date().getFullYear());
const top = Math.max(...full.flatMap(([, built, gone]) => [built, gone]));
const key = make('p', 'key');
key.append(make('i', 'built'), 'Built', make('i', 'gone'), 'Gone');
const bars = make('div', 'columns');
for (const [decade, built, gone] of full) {
  const group = make('button', 'column');
  group.type = 'button';
  const pair = make('span', 'pair');
  for (const [name, amount] of [['built', built], ['gone', gone]]) {
    const bar = make('i', name);
    bar.style.height = `${(amount / top) * 100}%`;
    pair.append(bar);
  }
  group.append(pair, make('span', 'when-built', `${decade}s`));
  hint(group, `${decade}s: about ${number(built)} built, ${number(gone)} gone`);
  bars.append(group);
}
chart.append(key, bars);
chart.hidden = false;
