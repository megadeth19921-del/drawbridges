import {
  bridges,
  filterBridges,
  filters,
  findBridge,
  isFiltered,
  loadCard,
  loadFacts,
  placeAddress,
  setFilters,
} from './bridges.js';
import { byId, debounce } from './dom.js';
import { createMap } from './map.js';
import { buildPanel, PATHS, showCount, showList, syncPanel } from './panel.js';
import { share } from './share.js';
import { foldSidebar } from './sidebar.js';

let map = null;
let shown = bridges;
let selected = null;
let listPosition = 0;
let around = null; // the visitor's spot and the bridges near it, while that list is open

/* On the website every bridge, country and state has its own address. In any other copy the part after # names the bridge. */
const { pages, open = '', country = '', region = '', places = '' } = document.documentElement.dataset;
const hasPages = pages !== undefined;
const home = new URL('.', document.baseURI).pathname;
const homeTitle = open ? 'Drawbridges of the World' : document.title;
const backTo = country || places ? location.pathname : `${hasPages ? home : location.pathname}#map`;

const listBridges = () => showList(shown, map, { onPick: pick, onPoint: prepareCard });

function applyFilters({ zoom = false } = {}) {
  shown = filterBridges();
  showCount(shown.length);
  listBridges();
  map?.show(shown);
  if (zoom && shown.length) isFiltered() ? map?.fit(shown) : map?.showWorld();
}

async function openCard(bridge, { move = true } = {}) {
  selected = bridge;
  history.replaceState(null, '', hasPages ? `${home}bridge/${bridge.slug}` : `#${bridge.slug}`);
  if (hasPages) document.title = bridge.name;
  map?.select(bridge);
  if (move) map?.goTo(bridge);
  const [{ showCard }, record] = await Promise.all([import('./card.js'), loadCard(bridge).catch(() => ({}))]);
  if (selected !== bridge) return;
  showCard(bridge, record, {
    onBack: closeCard,
    onLook: look,
    onZoom: () => map?.zoomIn(bridge),
    onTell: hasPages && (() => tell(bridge)),
    address: hasPages ? `${home}bridge/${bridge.slug}` : location.href,
  });
  if (byId('card').hidden) listPosition = byId('side').scrollTop;
  byId('finder').hidden = true;
  byId('near').hidden = true;
  byId('card').hidden = false;
  byId('side').scrollTop = 0;
  foldSidebar(false);
}

function closeCard({ stay = false } = {}) {
  selected = null;
  byId('finder').hidden = Boolean(around);
  byId('near').hidden = !around;
  byId('card').hidden = true;
  byId('side').scrollTop = listPosition;
  if (!stay) history.replaceState(null, '', backTo);
  document.title = homeTitle;
  map?.select(null);
  listBridges();
}

const pick = bridge => openCard(bridge);

/** Fetches the facts and the photo of a bridge that is likely to be opened next. */
async function prepareCard(bridge) {
  try {
    const [{ preparePhoto }, { photo }] = await Promise.all([import('./photo.js'), loadCard(bridge)]);
    preparePhoto(photo);
  } catch {
    /* Opening the card tries again. */
  }
}

/** The bridges around the visitor. The browser asks for permission first. */
async function openNear() {
  const button = byId('near-me');
  const note = byId('near-note');
  note.hidden = true;
  button.disabled = true;
  button.textContent = 'Searching';
  try {
    const { findMe, showNear } = await import('./near.js');
    const spot = await findMe();
    setFilters();
    syncPanel();
    applyFilters();
    const found = showNear(spot, { onBack: closeNear, onPick: pick, onPoint: prepareCard });
    around = { spot, found };
    listPosition = 0;
    byId('finder').hidden = true;
    byId('near').hidden = false;
    byId('side').scrollTop = 0;
    map?.showVisitor(spot, found);
  } catch (error) {
    note.textContent =
      error.code === 1
        ? "Your browser isn't sharing your location. Try typing your town in the search box."
        : "Couldn't find your location. Try typing your town in the search box.";
    note.hidden = false;
  }
  button.disabled = false;
  button.textContent = 'Near me';
}

function closeNear() {
  around = null;
  map?.showVisitor(null);
  byId('near').hidden = true;
  byId('finder').hidden = false;
  byId('side').scrollTop = 0;
  listBridges();
}

async function look(spot, mode) {
  const { openViewer } = await import('./viewer.js');
  openViewer(spot, mode);
}

async function tell(bridge) {
  const { openNote } = await import('./tell.js');
  openNote(bridge);
}

async function openDashboard() {
  const button = byId('open-dashboard');
  button.disabled = true;
  const [{ showDashboard }] = await Promise.all([import('./dashboard.js'), loadFacts()]);
  button.disabled = false;
  showDashboard({
    onClose() {
      if (selected) closeCard();
      syncPanel();
      applyFilters({ zoom: isFiltered() });
    },
    onPick(bridge) {
      syncPanel();
      applyFilters();
      openCard(bridge);
    },
  });
}

/** The first page of the site lies over the map. It is only there on the home address. */
const welcome = byId('welcome');
function showWelcome(on) {
  if (!welcome) return;
  document.body.classList.toggle('welcome', on);
  welcome.hidden = !on;
  byId('app').inert = on;
}
function enter() {
  history.pushState(null, '', backTo);
  showWelcome(false);
  foldSidebar(false);
}

function openFromAddress() {
  const atHome = location.pathname === home && !location.hash;
  if (atHome && selected) closeCard({ stay: true });
  showWelcome(atHome);
  const bridge = findBridge(decodeURIComponent(location.hash.slice(1)) || (selected ? '' : open));
  if (bridge && bridge !== selected) openCard(bridge);
}

const search = byId('search');
function runSearch(options) {
  filters.text = search.value;
  if (selected) closeCard();
  applyFilters(options);
}
search.addEventListener(
  'focus',
  () =>
    loadFacts().then(() => {
      if (filters.text) applyFilters();
    }),
  { once: true },
);
search.addEventListener(
  'input',
  debounce(() => runSearch(), 120),
);
search.addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  runSearch({ zoom: true });
  if (shown.length === 1) openCard(shown[0]);
});

byId('country').addEventListener('change', event => {
  Object.assign(filters, { country: event.target.value, region: '' });
  applyFilters({ zoom: true });
});
byId('clear').addEventListener('click', () => {
  if (country) return location.assign(`${home}#map`);
  setFilters();
  syncPanel();
  applyFilters({ zoom: true });
});
byId('share')?.addEventListener('click', ({ currentTarget }) => {
  const place = filters.country && { country: filters.country, region: filters.region };
  share(place ? byId('finder').querySelector('h1').textContent : homeTitle, place ? placeAddress(place) : home, currentTarget.querySelector('span'));
});
byId('open-dashboard').addEventListener('click', openDashboard);
byId('tell')?.addEventListener('click', () => tell());
if (navigator.geolocation) byId('near-me').addEventListener('click', openNear);
else byId('near-me').hidden = true;
/* Without its photo a pick is still a link */
welcome?.addEventListener('error', ({ target }) => target.remove(), true);
for (const photo of welcome?.querySelectorAll('img') ?? []) if (photo.complete && !photo.naturalWidth) photo.remove();
byId('enter')?.addEventListener('click', enter);
byId('enter-near')?.addEventListener('click', () => {
  enter();
  openNear();
});
byId('enter-country')?.addEventListener('change', ({ target }) => {
  enter();
  setFilters({ country: target.value });
  target.value = '';
  syncPanel();
  applyFilters({ zoom: true });
});
addEventListener('click', async ({ target }) => {
  const wanted = PATHS[target.dataset?.path];
  if (!wanted) return;
  if (!welcome?.hidden && welcome) enter();
  if (wanted.from || wanted.to) await loadFacts();
  setFilters(structuredClone(wanted));
  syncPanel();
  applyFilters({ zoom: true });
  byId('side').scrollTop = 0;
});
addEventListener('click', event => {
  const link = event.target.closest?.('a[href="./"]');
  if (!link || !welcome || location.pathname !== home || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  history.pushState(null, '', home);
  openFromAddress();
});
addEventListener('hashchange', openFromAddress);
addEventListener('popstate', openFromAddress);
addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || document.body.classList.contains('welcome')) return;
  if (event.key === '/' && document.activeElement !== search) {
    event.preventDefault();
    search.focus();
  }
  if (event.key !== 'Escape') return;
  if (selected) closeCard();
  else if (around) closeNear();
});

buildPanel(() => applyFilters());
if (country) {
  setFilters({ country, region });
  syncPanel();
}
applyFilters();
openFromAddress();

map = await createMap({
  onPick: bridge => openCard(bridge, { move: false }),
  onLook: look,
  onHover: prepareCard,
  onMove: () => {
    if (!selected && !around) listBridges();
  },
});
if (isFiltered()) applyFilters({ zoom: true });
if (around) map.showVisitor(around.spot, around.found);
if (selected) {
  map.select(selected);
  map.goTo(selected);
}
setTimeout(() => import('./card.js'), 1000);
