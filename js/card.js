import { aerialPhoto } from './aerial.js';
import { bridges, isAntique, isStanding, placeAddress } from './bridges.js';
import { diagram } from './diagram.js';
import { byId, el, icon, newTab, press } from './dom.js';
import { GONE, LIKELY_WORKING, STATUSES, typeColor, TYPES, WORKING } from './kinds.js';
import { distance, short } from './near.js';
import { chosenPhoto, findPhoto } from './photo.js';
import { isSaved, onSaved } from './saved.js';
import { share } from './share.js';
import { findStreetView, markMissing, serviceLinks, warmUp } from './streetview.js';

const isAddress = text => /^https?:/.test(text ?? '');
const siteName = address => new URL(address).hostname.replace(/^www\./, '');

const NEARBY_REACH = 25;
const NEARBY_LISTED = 5;

let current = null;

function syncSave() {
  const button = byId('card').querySelector('.save');
  if (!button || !current) return;
  const on = isSaved(current);
  press(button, on);
  button.title = on ? 'Saved' : 'Save';
}
onSaved(syncSave);

function statusBox(bridge, { why, whySource }) {
  if (isAntique(bridge) && bridge.status !== GONE) return null;
  const { label, mark, text } = STATUSES[bridge.status];
  const dot = el('i', { className: `mark ${mark}` });
  if (bridge.status === WORKING) dot.style.background = typeColor(bridge.type);
  if (bridge.status === LIKELY_WORKING) dot.style.borderColor = typeColor(bridge.type);
  const reason = el('small', { textContent: why || text });
  if (why && isAddress(whySource)) reason.append('. ', newTab(whySource, 'Source'));
  return el('div', { className: 'status' }, dot, el('b', { textContent: label }), reason);
}

function typeBox({ type }) {
  const [color, text] = TYPES[type];
  const name = type === 'Antique' ? 'Antique drawbridge' : type || 'Movable bridge';
  const box = el(
    'div',
    { className: 'how' },
    diagram(type),
    el('p', {}, el('b', { textContent: name }), text),
  );
  box.style.setProperty('--color', color);
  return box;
}

function factList({ lat, lon }, record) {
  const { alias, waterway, built, details, source, photoPage, photo } = record;
  const facts = [
    ['Also listed as', alias],
    ['Crosses', waterway],
    ['Built', built],
    ['Position', `${lat.toFixed(5)}, ${lon.toFixed(5)}`],
    ['Details', details],
    ['Source', isAddress(source) && newTab(source, siteName(source))],
    ['Photos', isAddress(photoPage) && !photo && newTab(photoPage, `on ${siteName(photoPage)}`)],
  ];
  return el(
    'dl',
    {},
    ...facts
      .filter(([, value]) => value)
      .flatMap(([name, value]) => [el('dt', { textContent: name }), el('dd', {}, value)]),
  );
}

/** The closest bridges that are still standing. Remote bridges have none in reach. */
function nearby(bridge, folder, onPick) {
  const closest = bridges
    .filter(other => other !== bridge && isStanding(other))
    .map(other => ({ other, far: distance(bridge, other) }))
    .filter(({ far }) => far <= NEARBY_REACH)
    .sort((a, b) => a.far - b.far)
    .slice(0, NEARBY_LISTED);
  if (!closest.length) return null;
  const link = ({ other, far }) => {
    const open = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      onPick(other);
    };
    return el(
      'li',
      {},
      el('a', { href: folder + other.slug, textContent: other.name, onclick: open }),
      el('small', { textContent: short(Math.max(far, 0.1)) }),
    );
  };
  return el('section', { className: 'nearby' }, el('h3', { textContent: 'Bridges nearby' }), el('ul', {}, ...closest.map(link)));
}

/** Draws the card in one go, so nothing moves while its pictures load. */
export function showCard(bridge, record, { onBack, onLook, onZoom, onTell, onSave, onPick, address }) {
  current = bridge;
  const place = [bridge.region, bridge.country].filter(Boolean).join(', ');
  const streetText = el('span', { textContent: 'Street view' });
  const streetButton = el(
    'button',
    { className: 'street', onclick: () => onLook(bridge, 'street') },
    icon('street'),
    streetText,
  );
  const aboveButton = el('button', { onclick: () => onLook(bridge, 'above') }, icon('satellite'), 'Satellite view');
  const copied = el('span', { className: 'copied', role: 'status' });
  const small = (name, label, onclick, ...more) =>
    el('button', { title: label, ariaLabel: label, onclick }, icon(name), ...more);
  const card = byId('card');
  card.replaceChildren(
    ...[
      el(
        'div',
        { className: 'bar' },
        small('back', 'Back', onBack),
        el(
          'div',
          { className: 'keep' },
          copied,
          small('share', 'Share', () => share(bridge.name, address, copied)),
          onSave && Object.assign(small('save', 'Save', () => onSave(!isSaved(bridge), copied)), { className: 'save' }),
          small('zoom', 'Zoom in', onZoom),
        ),
      ),
      el('h1', { textContent: bridge.name }),
      el('p', { className: 'where' }, onTell ? el('a', { href: placeAddress(bridge), textContent: place }) : place),
      statusBox(bridge, record),
      el('div', { className: 'look' }, streetButton, aboveButton),
      chosenPhoto(bridge, record.photo),
      typeBox(bridge),
      factList(bridge, record),
      nearby(bridge, onTell ? 'bridge/' : '#', onPick),
      aerialPhoto(bridge),
      el('div', { className: 'links' }, ...serviceLinks(bridge)),
      onTell && el('p', { className: 'tell' }, el('button', { textContent: 'Comment or report a mistake', onclick: onTell })),
    ].filter(Boolean),
  );

  syncSave();
  if (onTell) showNotes(bridge, card);

  /* Gets the next step ready: most people look at the bridge from here. */
  warmUp();
  import('./viewer.js');
  findStreetView(bridge).then(({ checked, spots }) => {
    if (!checked || spots.length) return;
    streetText.textContent = 'No street view';
    streetButton.disabled = true;
    markMissing(card.querySelector('.links [data-service=google]'));
  });

  /* A picture that has to be looked up first goes to the end, where it pushes nothing away. */
  if (!record.photo) {
    findPhoto(bridge, record.alias).then(photo => {
      if (photo && current === bridge) card.append(photo);
    });
  }
}

/** Posted comments about this bridge. Most bridges have none. */
async function showNotes(bridge, card) {
  try {
    const response = await fetch(`/api/bridge?slug=${bridge.slug}`);
    const notes = response.ok ? await response.json() : [];
    if (!notes.length || current !== bridge) return;
    const list = notes.flatMap(({ words, by }) => [el('p', { textContent: words }), el('small', { textContent: by })]);
    card.querySelector('.tell').before(el('section', { className: 'notes' }, el('h3', { textContent: 'Comments' }), ...list));
  } catch {
    /* The card is complete without them. */
  }
}
