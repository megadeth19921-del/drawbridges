import {
  bridges,
  filterBridges,
  filters,
  findBridge,
  isFiltered,
  loadCard,
  loadEstimates,
  loadFacts,
  placeAddress,
  setFilters,
} from './bridges.js';
import { cheer, countViewed } from './cheer.js';
import { byId, debounce, press } from './dom.js';
import { createMap } from './map.js';
import { buildPanel, PATHS, showCount, showList, showViewed, syncPanel } from './panel.js';
import { isSaved, isSignedIn, link, loadSaved, loadShared, onSaved, savedList, setSaved, setViewed, shareSaved, signIn } from './saved.js';
import { share } from './share.js';
import { foldSidebar } from './sidebar.js';

let map = null;
let mapReady;
const ready = new Promise(resolve => (mapReady = resolve));
let shown = bridges;
let selected = null;
let listPosition = 0;
let timelapse = null; // the module, while the timelapse is on
let mine = false; // while the visitor's own saved bridges are the only ones shown
let around = null; // the visitor's spot and the bridges near it, while that list is open

/* On the website every bridge, country and state has its own address. In any other copy the part after # names the bridge. */
const { pages, open = '', country = '', region = '', places = '', list = '' } = document.documentElement.dataset;
const hasPages = pages !== undefined;
const home = new URL('.', document.baseURI).pathname;
const ownTitle = document.title; // what this address came with, such as the bridge, its type and its place
const homeTitle = open ? 'Drawbridges of the World' : ownTitle;
const backTo = country || places || list ? location.pathname : `${hasPages ? home : location.pathname}#map`;

const timeAddress = `${backTo.split('#')[0]}#timelapse`;
const savedAddress = `${home}#saved`;
const restAddress = () => (timelapse ? timeAddress : mine ? savedAddress : backTo);

const listBridges = () => {
  if (timelapse?.isPlaying()) return;
  showList(timelapse ? timelapse.standingNow() : shown, map, { onPick: pick, onPoint: prepareCard });
};

const updateViewed = () => showViewed(isSignedIn(), { onPick: pick, onPoint: prepareCard });

function applyFilters({ zoom = false } = {}) {
  if (mine && !filters.only) endSaved();
  shown = filterBridges();
  showCount(shown.length);
  map?.show(shown);
  timelapse?.refresh();
  listBridges();
  updateViewed();
  if (zoom && shown.length) isFiltered() ? map?.fit(shown) : map?.showWorld();
}

async function openCard(bridge, { move = true } = {}) {
  if (timelapse?.isPlaying()) timelapse.pause();
  selected = bridge;
  history.replaceState(null, '', hasPages ? `${home}bridge/${bridge.slug}` : `#${bridge.slug}`);
  if (hasPages) document.title = bridge.slug === open ? ownTitle : bridge.name;
  map?.select(bridge);
  if (move) map?.goTo(bridge);
  const [{ showCard }, record] = await Promise.all([import('./card.js'), loadCard(bridge).catch(() => ({}))]);
  if (selected !== bridge) return;
  showCard(bridge, record, {
    onBack: closeCard,
    onLook: look,
    onPick: pick,
    onZoom: () => map?.zoomIn(bridge),
    onTell: hasPages && (() => tell(bridge)),
    onSave: hasPages && ((on, say) => save(bridge, on, say)),
    address: hasPages ? `${home}bridge/${bridge.slug}` : location.href,
  });
  if (byId('card').hidden) listPosition = byId('side').scrollTop;
  byId('finder').hidden = true;
  byId('near').hidden = true;
  byId('card').hidden = false;
  byId('side').scrollTop = 0;
  foldSidebar(false);
  if (hasPages) view(bridge);
}

function closeCard({ stay = false } = {}) {
  selected = null;
  byId('finder').hidden = Boolean(around);
  byId('near').hidden = !around;
  byId('card').hidden = true;
  byId('side').scrollTop = listPosition;
  if (!stay) history.replaceState(null, '', restAddress());
  document.title = homeTitle;
  map?.select(null);
  if (filters.viewed) applyFilters();
  else listBridges();
}

const pick = bridge => openCard(bridge);

async function view(bridge) {
  const before = countViewed();
  if (await setViewed(bridge)) cheer(before, countViewed());
}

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
  timelapse?.stop();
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
    const onReach = found => {
      around.found = found;
      map?.showVisitor(spot, found);
    };
    const found = showNear(spot, { onBack: closeNear, onPick: pick, onPoint: prepareCard, onReach });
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

/** Saves a bridge or takes it off the list. Someone who isn't signed in is asked to first. */
async function save(bridge, on, say) {
  if (!isSignedIn()) return signIn(bridge);
  try {
    await setSaved(bridge, on);
  } catch ({ message }) {
    say.textContent = message.length < 24 ? message : "Couldn't save";
    setTimeout(() => (say.textContent = ''), 3000);
  }
}

const savedBar = byId('saved-bar');
const sayInBar = text => (savedBar.querySelector('.say').textContent = text);

/** What can be done with the list that is on the map: the visitor's own, or one that somebody shared. */
function showSavedBar() {
  if (!savedBar) return;
  savedBar.hidden = !mine && !list;
  const count = filters.only?.size ?? 0;
  savedBar.querySelector('.actions').hidden = !count;
  byId('share-saved').hidden = !mine;
  byId('unshare').hidden = !mine || !link || !count;
  if (mine) sayInBar(count ? (link ? 'Anyone with the link sees your current list, but not your name.' : '') : 'Nothing saved yet. Open a bridge and press the bookmark at the top.');
}

function endSaved() {
  mine = false;
  press(byId('open-saved'), false);
  showSavedBar();
  if (location.hash === '#saved') history.replaceState(null, '', backTo);
}

/** Shows only the saved bridges, or everything again. */
function openSaved() {
  if (mine) {
    filters.only = null;
    return applyFilters({ zoom: true });
  }
  if (!isSignedIn()) return signIn(null, () => mine || openSaved());
  if (country || places || list) return location.assign(savedAddress);
  if (selected) closeCard();
  if (around) closeNear();
  setFilters({ only: savedList() });
  mine = true;
  press(byId('open-saved'), true);
  syncPanel();
  showSavedBar();
  applyFilters({ zoom: filters.only.size > 0 });
  history.replaceState(null, '', restAddress());
}

/* Keeps the button, the bar and the map in step with the account */
onSaved(() => {
  if (selected) view(selected);
  updateViewed();
  const button = byId('open-saved');
  if (!button) return;
  const saved = savedList();
  button.textContent = saved.size ? `Saved ${saved.size}` : 'Saved';
  if (mine) {
    if (filters.only.size !== saved.size) {
      filters.only = saved;
      applyFilters();
    }
    showSavedBar();
  } else if (location.hash === '#saved' && isSignedIn()) openSaved();
});

/** A list that somebody shared. Its address opens the map with those bridges. */
async function openShared() {
  filters.only = new Map();
  byId('clear').textContent = 'Show all drawbridges';
  const found = await loadShared(list).catch(() => undefined);
  if (found) filters.only = found;
  showSavedBar();
  applyFilters({ zoom: true });
  if (!found) {
    sayInBar(found === null ? "This list isn't shared anymore." : "The list didn't load. Try again in a moment.");
  }
}

async function exportList(kind) {
  const [module] = await Promise.all([import('./export.js'), loadFacts()]);
  const order = filters.only;
  const listed = [...filterBridges()].sort((a, b) => order.get(a.slug) - order.get(b.slug));
  if (kind === 'csv') module.downloadCsv(listed, 'drawbridge-list');
  else module.downloadKml(listed, 'drawbridge-list', bridge => new URL(`${home}bridge/${bridge.slug}`, location.href).href);
}

async function openDashboard() {
  if (timelapse?.isPlaying()) timelapse.pause();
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

async function openTimelapse() {
  const button = byId('open-timelapse');
  if (timelapse) return timelapse.stop();
  button.disabled = true;
  const [module] = await Promise.all([import('./timelapse.js'), loadFacts(), loadEstimates(), ready]);
  button.disabled = false;
  if (selected) closeCard();
  if (around) closeNear();
  if (matchMedia('(max-width: 760px)').matches) foldSidebar(true);
  timelapse = module;
  press(button, true);
  if (isFiltered()) map.fit(filterBridges({ gone: true }));
  else map.showWorld();
  history.replaceState(null, '', timeAddress);
  module.start(map, {
    onRest: listBridges,
    onStop() {
      timelapse = null;
      press(button, false);
      if (location.hash === '#timelapse') history.replaceState(null, '', restAddress());
      if (!selected && !around) listBridges();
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
  if (atHome) timelapse?.stop();
  if (location.hash === '#timelapse' && !timelapse) openTimelapse();
  if (location.hash === '#saved' && isSignedIn() && !mine) openSaved();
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
  debounce(() => filters.text !== search.value && runSearch(), 120),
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
  if (country || list) return location.assign(`${home}#map`);
  setFilters();
  syncPanel();
  applyFilters({ zoom: true });
});
byId('share')?.addEventListener('click', ({ currentTarget }) => {
  const place = filters.country && { country: filters.country, region: filters.region };
  const address = place ? placeAddress(place) : list ? location.pathname : home;
  share(place ? byId('finder').querySelector('h1').textContent : homeTitle, address, currentTarget.querySelector('span'));
});
byId('open-dashboard').addEventListener('click', openDashboard);
byId('open-timelapse').addEventListener('click', openTimelapse);
byId('tell')?.addEventListener('click', () => tell());
byId('open-saved')?.addEventListener('click', openSaved);
for (const button of document.querySelectorAll('[data-viewed]')) {
  button.addEventListener('click', () => {
    filters.viewed = filters.viewed === button.dataset.viewed ? '' : button.dataset.viewed;
    syncPanel();
    applyFilters({ zoom: true });
  });
}
byId('share-saved')?.addEventListener('click', async ({ currentTarget: button }) => {
  button.disabled = true;
  try {
    const id = link || (await shareSaved(true));
    await share('A list of drawbridges', `${home}list/${id}`, { set textContent(text) { button.textContent = text || 'Share list'; } });
  } catch ({ message }) {
    sayInBar(message);
  }
  button.disabled = false;
});
byId('unshare')?.addEventListener('click', async ({ currentTarget: button }) => {
  button.disabled = true;
  try {
    await shareSaved(false);
    sayInBar('The link no longer works. Sharing again makes a new one.');
  } catch ({ message }) {
    sayInBar(message);
  }
  button.disabled = false;
});
byId('list-csv')?.addEventListener('click', () => exportList('csv'));
byId('list-kml')?.addEventListener('click', () => exportList('kml'));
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
byId('enter-timelapse')?.addEventListener('click', () => {
  enter();
  openTimelapse();
});
byId('enter-saved')?.addEventListener('click', () => {
  enter();
  if (!mine) openSaved();
});
byId('enter-dashboard')?.addEventListener('click', () => {
  enter();
  openDashboard();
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
  else timelapse?.stop();
});

buildPanel(() => applyFilters());
if (country) {
  setFilters({ country, region });
  syncPanel();
}
if (list) openShared();
else applyFilters();
openFromAddress();
if (hasPages) loadSaved().catch(() => {});

map = await createMap({
  onPick: bridge => openCard(bridge, { move: false }),
  onLook: look,
  onHover: prepareCard,
  onMove: () => {
    if (!selected && !around) listBridges();
  },
});
mapReady();
if (isFiltered()) applyFilters({ zoom: true });
if (around) map.showVisitor(around.spot, around.found);
if (selected) {
  map.select(selected);
  map.goTo(selected);
}
setTimeout(() => import('./card.js'), 1000);
