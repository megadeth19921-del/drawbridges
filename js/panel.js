import { bridges, countBy, filters, isAntique, isFiltered, isStanding, types } from './bridges.js';
import { diagram } from './diagram.js';
import { hint } from './hint.js';
import { byId, el, fold, number, press, toggle } from './dom.js';
import { dotColor, GONE, STATUSES, STATUS_ORDER, typeColor, typeName, TYPES, WORKING } from './kinds.js';

const LIST_LENGTH = 80;
const TYPES_SHOWN = 6;

/* The links on the first page */
export const PATHS = {
  oldest: { to: 1899 },
  newest: { from: 2015 },
  castles: { types: new Set(['Antique']) },
  gone: { statuses: new Set([GONE]) },
};

const standing = bridges.filter(isStanding);
const byCountry = countBy(standing, bridge => bridge.country).sort((a, b) => a[0].localeCompare(b[0]));
const statusButtons = new Map();
const typeButtons = new Map();

function filterButton(set, value, onChange, ...content) {
  const button = el(
    'button',
    {
      onclick() {
        toggle(set(), value);
        press(button, set().has(value));
        onChange();
      },
    },
    ...content,
  );
  press(button, false);
  return button;
}

function buildStatuses(onChange) {
  const counts = new Map(
    countBy(
      bridges.filter(bridge => !isAntique(bridge)),
      bridge => bridge.status,
    ),
  );
  for (const status of STATUS_ORDER.filter(status => counts.has(status))) {
    const { label, mark, text } = STATUSES[status];
    const button = filterButton(
      () => filters.statuses,
      status,
      onChange,
      el('i', { className: `mark ${mark}` }),
      label,
      el('span', { textContent: number(counts.get(status)) }),
    );
    hint(button, text);
    statusButtons.set(status, button);
  }
  byId('statuses').append(...statusButtons.values());
}

function buildTypes(onChange) {
  const counts = new Map(
    types.map(type => [
      type,
      bridges.filter(bridge => bridge.type === type && bridge.status !== GONE).length,
    ]),
  );
  const last = ['Antique', ''];
  const ordered = types
    .filter(type => counts.get(type))
    .sort((a, b) => last.indexOf(a) - last.indexOf(b) || counts.get(b) - counts.get(a));
  const rare = [];
  ordered.forEach((type, position) => {
    const button = filterButton(
      () => filters.types,
      type,
      onChange,
      el('i', { className: 'mark' }),
      typeName(type),
      el('span', { textContent: number(counts.get(type)) }),
    );
    button.querySelector('i').style.background = typeColor(type);
    hint(button, TYPES[type][1], () => {
      const drawing = diagram(type);
      drawing.style.setProperty('--color', typeColor(type));
      return drawing;
    });
    if (position >= TYPES_SHOWN) {
      button.hidden = true;
      rare.push(button);
    }
    typeButtons.set(type, button);
  });
  const more = el('button', {
    className: 'more',
    textContent: 'Less common types',
    onclick() {
      rare.forEach(button => {
        button.hidden = false;
      });
      more.remove();
    },
  });
  byId('types').append(...typeButtons.values(), ...(rare.length ? [more] : []));
}

export function buildPanel(onChange) {
  buildStatuses(onChange);
  buildTypes(onChange);
  for (const select of document.querySelectorAll('#country, #enter-country')) {
    select.append(
      ...byCountry.map(([country, count]) =>
        el('option', { value: country, textContent: `${country} (${number(count)})` }),
      ),
    );
  }
}

/** Puts the shared filters back into the controls after something else changed them. */
export function syncPanel() {
  byId('search').value = filters.text;
  byId('country').value = filters.country;
  statusButtons.forEach((button, status) => press(button, filters.statuses.has(status)));
  typeButtons.forEach((button, type) => {
    press(button, filters.types.has(type));
    if (filters.types.has(type)) button.hidden = false;
  });
}

export function showCount(found) {
  const filtered = isFiltered();
  const { only } = filters;
  const shared = document.documentElement.dataset.list;
  const bridges = found === 1 ? 'bridge' : 'bridges';
  byId('count').textContent = only
    ? only.size
      ? `${number(found)} ${shared ? `${bridges} on this list` : `saved ${bridges}`}`
      : ''
    : filtered
    ? `${number(found)} ${bridges} found`
    : `${number(standing.length)} movable bridges in ${byCountry.length} countries`;
  byId('clear').hidden = !filtered;
  byId('start')?.toggleAttribute('hidden', filtered);
}

/* Names that start with a letter come before 's-Gravelandsebrug and 1. Südwieke. */
const plain = new Set(bridges.filter(({ name }) => /^\p{L}/u.test(name)));
const plainFirst = list => [
  ...list.filter(bridge => plain.has(bridge)),
  ...list.filter(bridge => !plain.has(bridge)),
];

/** Name matches first, short names before long ones. */
function byRelevance(text) {
  const wanted = fold(text);
  const rank = bridge => (fold(bridge.name).includes(wanted) ? 0 : 1000) + bridge.name.length;
  return (a, b) => rank(a) - rank(b);
}

/** Lists the bridges in view, or every match while searching. */
export function showList(shown, map, { onPick, onPoint }) {
  const text = filters.text.trim();
  const { only } = filters;
  const listed = text
    ? [...shown].sort(byRelevance(text))
    : only
      ? [...shown].sort((a, b) => only.get(a.slug) - only.get(b.slug))
      : plainFirst(map ? map.inView(shown) : shown);
  const length = only ? listed.length : LIST_LENGTH;
  const total = number(listed.length);
  byId('in-view').hidden = only?.size === 0;
  byId('in-view').textContent = text
    ? `${total} found`
    : only
      ? `${document.documentElement.dataset.list ? 'On this list' : 'Saved'}: ${total}`
    : listed.length > LIST_LENGTH
      ? `On the map now: ${LIST_LENGTH} of ${total}`
      : `On the map now: ${total}`;
  byId('list').replaceChildren(
    ...listed.slice(0, length).map(bridge => {
      const dot = el('i');
      dot.style.background = dotColor(bridge);
      const status = bridge.status === WORKING ? '' : STATUSES[bridge.status].label.toLowerCase();
      const line = [bridge.type || 'Type not confirmed', status, bridge.region, bridge.country]
        .filter(Boolean)
        .join(', ');
      return el(
        'li',
        {},
        el(
          'button',
          { onclick: () => onPick(bridge), onpointerenter: () => onPoint(bridge) },
          dot,
          el('b', { textContent: bridge.name }),
          el('small', { textContent: line }),
        ),
      );
    }),
  );
}
