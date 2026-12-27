import { el, icon, memory, newTab, press } from './dom.js';
import {
  aerialFrame,
  aerialPage,
  findFirstSpot,
  findStreetView,
  localStreetView,
  streetFrame,
  streetPage,
} from './streetview.js';

/* A bridge from above and from the street, side by side or one at a time. */
const MODES = { both: ['both', 'Both'], above: ['satellite', 'Satellite'], street: ['street', 'Street'] };

let place = null;
let spot = null;
let spots = [];
let framesBlocked = false;

const iconButton = (symbol, label, onclick) => {
  const button = el('button', { title: label, onclick }, icon(symbol));
  button.setAttribute('aria-label', label);
  return button;
};

const title = el('h2');
const openPage = newTab('', icon('external'), el('span', { textContent: 'Google Maps' }));
openPage.title = 'Open in Google Maps';
openPage.setAttribute('aria-label', 'Google Maps');
const above = el('section');
const street = el('section');
const spotBar = el('div', { className: 'spots' });
const panes = el('div', { className: 'panes' }, above, street);
const modeButtons = Object.entries(MODES).map(([mode, [symbol, label]]) => {
  const onclick = () => {
    setMode(mode);
    memory.set('view', mode);
  };
  const button = el('button', { onclick }, icon(symbol), label);
  button.dataset.mode = mode;
  return button;
});
const viewer = el(
  'dialog',
  { id: 'viewer', tabIndex: -1 },
  el(
    'header',
    {},
    title,
    el('div', { className: 'modes' }, ...modeButtons),
    openPage,
    iconButton('close', 'Close', () => viewer.close()),
  ),
  panes,
);
viewer.setAttribute('aria-label', 'Look at the bridge');
document.body.append(viewer);

const remembered = () => (memory.get('view') in MODES ? memory.get('view') : 'both');

/** Shows one view or both. A view that is not on screen is not loaded. */
function setMode(mode) {
  panes.dataset.mode = mode;
  modeButtons.forEach(button => press(button, button.dataset.mode === mode));
  openPage.href = mode === 'street' && spot ? streetPage(spot) : aerialPage(place);
  if (mode !== 'street' && !above.hasChildNodes()) showAbove();
  if (mode !== 'above' && spot && !street.querySelector('iframe')) showStreet();
}

const frame = (src, label) =>
  el('iframe', { src, title: label, allowFullscreen: true, referrerPolicy: 'no-referrer-when-downgrade' });
const message = (text, link) => el('div', { className: 'message' }, el('span', { textContent: text }), link);

function showAbove() {
  above.replaceChildren(
    framesBlocked
      ? message('Satellite view opens in a new tab here.', newTab(aerialPage(place), 'Open satellite view'))
      : frame(aerialFrame(place), 'Satellite view'),
  );
}

function showStreet() {
  if (framesBlocked) {
    street.replaceChildren(
      message('Street view opens in a new tab here.', newTab(streetPage(spot), 'Open street view')),
    );
    return;
  }
  street.replaceChildren(frame(streetFrame(spot), 'From the street'), spotBar);
}

function drawSpotBar() {
  const controls = [
    iconButton('previous', 'Previous spot', () => step(-1)),
    el('span', { textContent: `Spot ${spots.indexOf(spot) + 1} of ${spots.length}` }),
    iconButton('next', 'Next spot', () => step(1)),
  ];
  spotBar.replaceChildren(...[...(spots.length > 1 ? controls : []), localStreetView(place)].filter(Boolean));
}

function step(direction) {
  if (spots.length < 2) return;
  spot = spots[(spots.indexOf(spot) + direction + spots.length) % spots.length];
  drawSpotBar();
  showStreet();
  setMode(panes.dataset.mode);
}

/** `mode` is the view to start with. Without one it is the view used last. */
export async function openViewer(target, mode = remembered()) {
  place = target;
  spot = null;
  spots = [];
  title.textContent = target.name;
  modeButtons.forEach(button => {
    button.disabled = false;
  });
  above.replaceChildren();
  street.replaceChildren(message('Checking for street view'));
  drawSpotBar();
  if (!viewer.open) viewer.showModal();
  viewer.focus();
  setMode(mode);

  const isCurrent = () => place === target && viewer.open;
  const first = await findFirstSpot(target);
  if (!isCurrent()) return;
  if (first) {
    spot = first;
    setMode(panes.dataset.mode);
    ({ spots } = await findStreetView(target));
    if (isCurrent()) drawSpotBar();
    return;
  }
  street.replaceChildren(message('No street view here.', localStreetView(target)));
  modeButtons.forEach(button => {
    button.disabled = button.dataset.mode === 'both';
  });
  setMode('above');
}

viewer.addEventListener('close', () => {
  above.replaceChildren();
  street.replaceChildren();
});
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
});
/* Some hosts forbid frames from other sites. Then both views become links. */
document.addEventListener('securitypolicyviolation', event => {
  if (framesBlocked || !/frame|child/.test(event.effectiveDirective)) return;
  framesBlocked = true;
  if (!viewer.open) return;
  if (above.hasChildNodes()) showAbove();
  if (spot) showStreet();
});
