import {
  bridges,
  countBy,
  filterBridges,
  filters,
  isAntique,
  isFiltered,
  isStanding,
  setFilters,
  types,
} from './bridges.js';
import { diagram } from './diagram.js';
import { debounce, el, fold, icon, newTab, number, press, toggle } from './dom.js';
import { hint } from './hint.js';
import { CARRIES, GONE, NOT_WORKING, STATUSES, STATUS_ORDER, typeColor, typeName, TYPES, WORKING } from './kinds.js';

const PAGE = 100;
const BARS_SHOWN = 6;
const FIRST_DECADE = 1800;
const LAST_DECADE = 2020;
/** The bars of the timeline as [first year, last year]: three centuries, then every ten years. */
const PERIODS = [
  [1500, 1599],
  [1600, 1699],
  [1700, 1799],
  ...Array.from({ length: (LAST_DECADE - FIRST_DECADE) / 10 + 1 }, (_, index) => {
    const decade = FIRST_DECADE + index * 10;
    return [decade, decade + 9];
  }),
];
const PERIOD_LABELS = new Set([1500, 1800, 1860, 1900, 1940, 1980, 2020]);

const EXAMPLES = [
  [
    'Swing bridges in Louisiana',
    { country: 'United States', region: 'Louisiana', types: new Set(['Swing']) },
  ],
  ['Railroad lift bridges', { types: new Set(['Lift']), carries: 't' }],
  ['Built before 1900', { to: 1899 }],
  ['Built since 2015', { from: 2015 }],
  ['New Jersey', { country: 'United States', region: 'New Jersey' }],
  ['Not working', { statuses: new Set([NOT_WORKING]) }],
  ['Gone', { statuses: new Set([GONE]) }],
  ['Castle drawbridges', { types: new Set(['Antique']) }],
];

const statusName = bridge =>
  isAntique(bridge) && bridge.status !== GONE ? '' : STATUSES[bridge.status].label;
const COLUMNS = [
  { key: 'name', title: 'Bridge' },
  { key: 'built', title: 'Built', sortValue: bridge => Number(bridge.built) || null },
  { key: 'type', title: 'Type' },
  { key: 'status', title: 'Status', sortValue: bridge => STATUS_ORDER.indexOf(bridge.status) },
  { key: 'waterway', title: 'Crosses' },
  { key: 'facts', title: 'Details' },
];
const ORDERS = [
  ['built', 1, 'Oldest first'],
  ['built', -1, 'Newest first'],
  ['name', 1, 'By name'],
  ['country', 1, 'By country'],
  ['region', 1, 'By state or region'],
  ['type', 1, 'By type'],
  ['status', 1, 'By status'],
  ['waterway', 1, 'By waterway'],
];

let rows = [];
let rowsShown = PAGE;
let sorting = { key: 'built', direction: 1 };
let allCountries = false;
let allTypes = false;
let handlers = {};

/* Controls */
const labeled = (node, label) => {
  node.setAttribute('aria-label', label);
  return node;
};
const option = (value, textContent) => el('option', { value, textContent });
const select = (label, all, options = []) => labeled(el('select', {}, option('', all), ...options), label);
const yearInput = label =>
  labeled(el('input', { type: 'number', min: 1000, max: 2100, placeholder: 'Year' }), label);

const present = new Set(bridges.map(bridge => bridge.status));
const countryCounts = countBy(bridges.filter(isStanding), bridge => bridge.country).sort((a, b) =>
  a[0].localeCompare(b[0]),
);
const controls = {
  text: labeled(
    el('input', {
      type: 'search',
      placeholder: 'Bridge, town, river or railroad',
      title: 'Name, town, waterway, year, railroad or any other detail',
      autocomplete: 'off',
    }),
    'Search',
  ),
  country: select(
    'Country',
    'Any country',
    countryCounts.map(([name, count]) => option(name, `${name} (${number(count)})`)),
  ),
  region: select('State or region', 'Any state or region'),
  type: select(
    'Type',
    'Any type',
    types
      .filter(type => bridges.some(bridge => bridge.type === type))
      .map(type => option(type || 'none', typeName(type))),
  ),
  status: select(
    'Status',
    'Any status',
    STATUS_ORDER.filter(status => present.has(status)).map(status => option(status, STATUSES[status].label)),
  ),
  carries: select(
    'Carries',
    'Any traffic',
    Object.entries(CARRIES).map(([key, name]) => option(key, name)),
  ),
  from: yearInput('Built from year'),
  to: yearInput('Built up to year'),
};

/* Page */
const headline = el('h2');
const summary = el('p', { className: 'summary' });
const typeBars = el('div', { className: 'bars kinds still' });
const countryTitle = el('h3');
const countryBars = el('div', { className: 'bars' });
const decadeBars = el('div', { className: 'decades' });
const decadeLabels = el(
  'div',
  { className: 'decade-labels' },
  ...PERIODS.map(([start]) => el('span', { textContent: PERIOD_LABELS.has(start) ? start : '' })),
);
const decadeText = el('p', { className: 'decade-text' });
const table = el('div', { className: 'table' });
const tableTitle = el('h3');
const order = labeled(
  el(
    'select',
    {},
    ...ORDERS.map(([, , name], index) => option(String(index), name)),
    option('', 'Custom'),
  ),
  'Order of the list',
);
const clear = el('button', { onclick: () => change({}, { reset: true }) }, icon('reset'), 'Clear filters');
const showOnMap = el('span');
const extra = el(
  'div',
  { className: 'extra', hidden: true },
  controls.region,
  controls.carries,
  el('div', { className: 'years' }, 'Built', controls.from, 'to', controls.to),
);
const moreFilters = el('button', {
  textContent: 'More filters',
  onclick() {
    openExtra(extra.hidden);
  },
});
const nothing = el('p', {
  className: 'nothing',
  textContent: 'Nothing found. Try clearing a filter or searching for something shorter.',
});
const more = el('button', {
  textContent: `Show ${PAGE} more`,
  onclick() {
    rowsShown += PAGE;
    drawTable();
  },
});

const credit = el(
  'p',
  { className: 'credit' },
  'Built partly from ',
  newTab('https://www.openstreetmap.org/copyright', 'OpenStreetMap'),
  ', ',
  newTab('https://www.bridgehunter.com/', 'Bridgehunter'),
  ', ',
  newTab('https://www.brueckenweb.de/', 'Brückenweb'),
  ' and ',
  newTab('https://movablebridges.org.uk/', 'Movable Bridges in the British Isles'),
  '. The list is available under the ',
  newTab('https://opendatacommons.org/licenses/odbl/1-0/', 'Open Database License'),
  '.',
);
const about = el(
  'p',
  { className: 'credit' },
  'Put together by ',
  el('a', { href: '/', textContent: 'Kevin Krzynowek' }),
  '.',
);

const dashboard = el(
  'dialog',
  { id: 'dashboard', tabIndex: -1 },
  el(
    'div',
    { className: 'wrap' },
    el(
      'header',
      {},
      el('div', {}, headline, summary),
      el(
        'div',
        { className: 'actions' },
        clear,
        el('button', { className: 'main', onclick: () => dashboard.close() }, icon('map'), showOnMap),
      ),
    ),
    el(
      'div',
      { className: 'controls' },
      controls.text,
      controls.country,
      controls.type,
      controls.status,
      moreFilters,
      extra,
    ),
    el(
      'div',
      { className: 'examples' },
      el('span', { textContent: 'Try' }),
      el(
        'div',
        {},
        ...EXAMPLES.map(([textContent, wanted]) =>
          el('button', { textContent, onclick: () => change(structuredClone(wanted), { reset: true }) }),
        ),
      ),
    ),
    el(
      'div',
      { className: 'charts' },
      el('section', {}, countryTitle, countryBars),
      el('section', {}, el('h3', { textContent: 'Types of drawbridges' }), typeBars),
      el(
        'section',
        {},
        el('h3', { textContent: 'When they were built' }),
        decadeBars,
        decadeLabels,
        decadeText,
      ),
    ),
    el(
      'div',
      { className: 'table-head' },
      tableTitle,
      el(
        'div',
        { className: 'actions' },
        order,
        el('button', { onclick: download }, icon('download'), 'Download (CSV)'),
      ),
    ),
    table,
    nothing,
    more,
    about,
    credit,
  ),
);
labeled(dashboard, 'Dashboard');
document.body.append(dashboard);

function change(changes, { reset = false } = {}) {
  if (reset) setFilters(changes);
  else Object.assign(filters, changes);
  draw();
}

function openExtra(open) {
  extra.hidden = !open;
  moreFilters.textContent = open ? 'Fewer filters' : 'More filters';
  moreFilters.setAttribute('aria-expanded', open);
}

function syncControls() {
  const regions = countBy(
    bridges.filter(bridge => bridge.country === filters.country),
    bridge => bridge.region,
  ).sort((a, b) => a[0].localeCompare(b[0]));
  controls.region.replaceChildren(
    option('', filters.country ? 'Any state or region' : 'Pick a country first'),
    ...regions.map(([name, count]) => option(name, `${name} (${number(count)})`)),
  );
  controls.region.disabled = !filters.country;
  const only = set => (set.size === 1 ? [...set][0] : undefined);
  const type = only(filters.types);
  if (document.activeElement !== controls.text) controls.text.value = filters.text;
  controls.country.value = filters.country;
  controls.region.value = filters.region;
  controls.type.value = type === undefined ? '' : type || 'none';
  controls.status.value = only(filters.statuses) ?? '';
  controls.carries.value = filters.carries;
  controls.from.value = filters.from || '';
  controls.to.value = filters.to || '';
  if (filters.region || filters.carries || filters.from || filters.to) openExtra(true);
  clear.hidden = !isFiltered();
}

/* Charts */
function barButton(label, count, largest, { drawing, color, on, onclick, about }) {
  const bar = el('i');
  bar.style.width = `${(count / largest) * 100}%`;
  const button = el(
    'button',
    { onclick },
    drawing,
    el('span', { textContent: label }),
    el('span', { className: 'track' }, bar),
    el('span', { textContent: number(count) }),
  );
  if (color) button.style.setProperty('--color', color);
  else if (count === largest) button.className = 'top';
  if (about) hint(button, about);
  press(button, on);
  return button;
}

const largestFirst = counts => counts.sort((a, b) => b[1] - a[1]);

/** The six largest bars, with a link to the rest. */
function fillBars(box, counts, all, onToggle, what, toButton) {
  box.replaceChildren(...counts.slice(0, all ? undefined : BARS_SHOWN).map(toButton));
  if (counts.length <= BARS_SHOWN) return;
  box.append(
    el('button', {
      textContent: all ? 'Show fewer' : `${counts.length - BARS_SHOWN} more ${what}`,
      onclick: onToggle,
    }),
  );
}

function drawTypes() {
  const totals = new Map(countBy(rows, bridge => typeName(bridge.type)));
  const counts = largestFirst(
    types.map(type => [type, totals.get(typeName(type)) ?? 0]).filter(([, count]) => count),
  );
  const toggleAll = () => {
    allTypes = !allTypes;
    drawTypes();
  };
  fillBars(typeBars, counts, allTypes, toggleAll, 'types', ([type, count]) =>
    barButton(typeName(type), count, counts[0][1], {
      drawing: diagram(type),
      color: typeColor(type),
      about: TYPES[type][1],
      on: filters.types.has(type),
      onclick() {
        toggle(filters.types, type);
        draw();
      },
    }),
  );
}

function drawCountries() {
  const inside = Boolean(filters.country);
  const counts = largestFirst(countBy(rows, bridge => (inside ? bridge.region : bridge.country)));
  countryTitle.textContent = inside ? `Where in ${filters.country}` : 'Where they are';
  const toggleAll = () => {
    allCountries = !allCountries;
    drawCountries();
  };
  fillBars(countryBars, counts, allCountries, toggleAll, inside ? 'places' : 'countries', ([name, count]) =>
    barButton(name, count, counts[0][1], {
      on: inside && filters.region === name,
      onclick: () =>
        change(inside ? { region: filters.region === name ? '' : name } : { country: name, region: '' }),
    }),
  );
}

/** Counts the vanished ones too, so a bar shows as many as a click on it finds. */
function drawDecades() {
  const all = filterBridges({ castles: true, gone: true });
  const years = all.map(bridge => Number(bridge.built)).filter(Boolean);
  const counts = PERIODS.map(([start, end]) => years.filter(year => year >= start && year <= end).length);
  const largest = Math.max(1, ...counts);
  const peak = PERIODS[counts.indexOf(largest)][0];
  const busiest = largest > 1 ? `The ${peak}s had the most, with ${number(largest)}. ` : '';
  const total = `${busiest}The year is known for ${number(years.length)} of ${number(all.length)}, including the ones that are gone.`;
  const reset = () => {
    decadeText.textContent = total;
  };
  decadeBars.replaceChildren(
    ...PERIODS.map(([from, to], index) => {
      const count = counts[index];
      const label = `${from}s: ${number(count)} ${count === 1 ? 'bridge' : 'bridges'}`;
      const on = filters.from === from && filters.to === to;
      const show = () => {
        decadeText.textContent = label;
      };
      const bar = el('i');
      if (count) bar.style.height = `max(3px, ${(count / largest) * 100}%)`;
      if (count === largest) bar.className = 'top';
      const button = labeled(
        el(
          'button',
          {
            onmouseenter: show,
            onfocus: show,
            onmouseleave: reset,
            onblur: reset,
            onclick: () => change(on ? { from: 0, to: 0 } : { from, to }),
          },
          bar,
        ),
        label,
      );
      press(button, on);
      return button;
    }),
  );
  reset();
}

/** One sentence that says what is on the screen, and one with the figures behind it. */
function drawHeadline() {
  const { length } = rows;
  const [place, count] = largestFirst(countBy(rows, bridge => bridge.country))[0] ?? ['', 0];
  const share = count / length;
  const name = /^(Netherlands|United|Isle)/.test(place) ? `the ${place}` : place;
  if (isFiltered()) headline.textContent = `${number(length)} ${length === 1 ? 'bridge' : 'bridges'} found`;
  else if (Math.abs(share - 1 / 3) < 0.02)
    headline.textContent = `One in three of these drawbridges is in ${name}`;
  else headline.textContent = `${Math.round(share * 100)}% of these drawbridges are in ${name}`;

  const places = new Set(rows.map(bridge => bridge.country)).size;
  const working = rows.filter(bridge => bridge.status === WORKING && !isAntique(bridge)).length;
  const photos = rows.filter(bridge => bridge.hasPhoto).length;
  const castles = rows.filter(isAntique).length;
  const opening = rows.every(isAntique) ? '' : `${number(working)} still open for boats and `;
  summary.textContent = length
    ? `${number(length)} ${length === 1 ? 'bridge' : 'bridges'} in ${number(places)} ${places === 1 ? 'country' : 'countries'}${castles && castles < length ? `, ${number(castles)} of them at castles and forts` : ''}. ${opening}${number(photos)} have a photo.`
    : '';
  showOnMap.textContent = isFiltered() ? 'Show these on the map' : 'Back to the map';
  tableTitle.textContent = `${isFiltered() ? 'These' : 'All'} ${number(length)}`;
}

function sortRows() {
  const { key, direction } = sorting;
  const plain = bridge => fold(bridge[key] ?? '').replace(/^[^\p{L}\p{N}]+/u, '') || null;
  const sortValue = COLUMNS.find(column => column.key === key)?.sortValue ?? plain;
  const keyed = rows.map(bridge => [sortValue(bridge), bridge]);
  keyed.sort(([a], [b]) => {
    if (a === null || b === null) return (a === null) - (b === null);
    return (a < b ? -1 : a > b ? 1 : 0) * direction;
  });
  return keyed.map(([, bridge]) => bridge);
}

function heading({ key, title }) {
  const current = sorting.key === key;
  const arrow = current ? (sorting.direction > 0 ? ' ▲' : ' ▼') : '';
  const cell = el(
    'th',
    { scope: 'col' },
    el('button', {
      textContent: title + arrow,
      onclick() {
        sorting = { key, direction: current ? -sorting.direction : 1 };
        drawTable();
      },
    }),
  );
  if (current) cell.ariaSort = sorting.direction > 0 ? 'ascending' : 'descending';
  return cell;
}

function tableRow(bridge) {
  const pick = () => {
    const { onPick } = handlers;
    handlers = {};
    dashboard.close();
    onPick(bridge);
  };
  const drawing = diagram(bridge.type);
  drawing.style.setProperty('--color', typeColor(bridge.type));
  const place = [bridge.region, bridge.country].filter(Boolean).join(', ');
  return el(
    'tr',
    {},
    el(
      'td',
      {},
      el(
        'div',
        { className: 'who' },
        drawing,
        el(
          'span',
          {},
          el('button', { textContent: bridge.name, onclick: pick }),
          el('small', { textContent: place }),
        ),
      ),
    ),
    el('td', { className: 'short', textContent: bridge.built }),
    el('td', { className: 'short', textContent: typeName(bridge.type) }),
    el('td', { className: 'short', textContent: statusName(bridge) }),
    el('td', { textContent: bridge.waterway }),
    el('td', { className: 'details', textContent: bridge.facts }),
  );
}

function drawTable() {
  const sorted = sortRows();
  const position = ORDERS.findIndex(
    ([key, direction]) => key === sorting.key && direction === sorting.direction,
  );
  order.value = position < 0 ? '' : String(position);
  table.replaceChildren(
    el(
      'table',
      { className: 'still' },
      el('thead', {}, el('tr', {}, ...COLUMNS.map(heading))),
      el('tbody', {}, ...sorted.slice(0, rowsShown).map(tableRow)),
    ),
  );
  table.hidden = !rows.length;
  order.parentElement.parentElement.hidden = !rows.length;
  nothing.hidden = rows.length > 0;
  more.hidden = rowsShown >= rows.length;
}

function draw() {
  rows = filterBridges({ castles: true });
  rowsShown = PAGE;
  syncControls();
  drawHeadline();
  drawTypes();
  drawCountries();
  drawDecades();
  drawTable();
}

/* Download. A leading quote keeps spreadsheets from reading a name as a formula. */
function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function download() {
  const header = [
    'Name',
    'Type',
    'Status',
    'Region',
    'Country',
    'Crosses',
    'Built',
    'Carries',
    'Details',
    'Latitude',
    'Longitude',
  ];
  const lines = rows.map(bridge =>
    [
      bridge.name,
      bridge.type,
      statusName(bridge) || 'Antique',
      bridge.region,
      bridge.country,
      bridge.waterway,
      bridge.built,
      [...bridge.carries].map(key => CARRIES[key]).join(' and '),
      bridge.facts,
      bridge.lat,
      bridge.lon,
    ]
      .map(csvCell)
      .join(','),
  );
  const file = new Blob([`\ufeff${[header.join(','), ...lines].join('\r\n')}`], { type: 'text/csv' });
  const href = URL.createObjectURL(file);
  el('a', { href, download: 'drawbridges.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

/* Events */
order.addEventListener('change', () => {
  if (order.value === '') return;
  const [key, direction] = ORDERS[order.value];
  sorting = { key, direction };
  drawTable();
});
const oneOf = value => new Set(value === '' ? [] : [value]);
controls.text.addEventListener(
  'input',
  debounce(() => change({ text: controls.text.value }), 140),
);
controls.country.addEventListener('change', () => change({ country: controls.country.value, region: '' }));
controls.region.addEventListener('change', () => change({ region: controls.region.value }));
controls.type.addEventListener('change', () =>
  change({ types: controls.type.value === 'none' ? new Set(['']) : oneOf(controls.type.value) }),
);
controls.status.addEventListener('change', () =>
  change({ statuses: controls.status.value === '' ? new Set() : new Set([Number(controls.status.value)]) }),
);
controls.carries.addEventListener('change', () => change({ carries: controls.carries.value }));
controls.from.addEventListener('change', () => change({ from: Number(controls.from.value) || 0 }));
controls.to.addEventListener('change', () => change({ to: Number(controls.to.value) || 0 }));
dashboard.addEventListener('close', () => handlers.onClose?.());

export function showDashboard({ onClose, onPick }) {
  handlers = { onClose, onPick };
  draw();
  dashboard.showModal();
  dashboard.focus();
  dashboard.scrollTop = 0;
}
