import { fold } from './dom.js';
import { GONE, STATUSES } from './kinds.js';

const CARD_FILES = 64;

/* Browsers check for a newer file each time, so the list and the facts always belong together. */
const getJson = path =>
  fetch(new URL(`../${path}`, import.meta.url), { cache: 'no-cache' }).then(response => {
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  });

const slugify = name =>
  fold(name)
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ł/g, 'l')
    .replace(/ß/g, 'ss')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const file = await getJson('data/bridges.json');

export const types = file.types;
export const bridges = file.rows.map((row, index) => {
  const [name, type, lat, lon, country, region, status = 0, flags = '', slug] = row;
  return {
    index,
    name,
    lat,
    lon,
    region,
    status,
    type: file.types[type],
    country: file.countries[country],
    carries: flags.replace('p', ''),
    hasPhoto: flags.includes('p'),
    slug: slug || slugify(name),
    waterway: '',
    built: '',
    local: '',
    alias: '',
    facts: '',
    gone: '',
  };
});

/* Only these countries have a page for each state or province. */
const BY_REGION = ['United States', 'Netherlands', 'United Kingdom', 'Canada'];

/** The address of the page that lists the bridges of a state, province or country. */
export const placeAddress = ({ country, region }) =>
  `in/${slugify(country)}${region && BY_REGION.includes(country) ? `/${slugify(region)}` : ''}`;

const slugs = new Map(bridges.map(bridge => [bridge.slug, bridge]));
export const findBridge = slug => slugs.get(slug);

export const isAntique = bridge => bridge.type === 'Antique';
export const isStanding = bridge => bridge.status !== GONE && !isAntique(bridge);

/* What was found out about each bridge is spread over small files, so a card only loads its own. */
const cardFiles = new Map();
const cardFile = slug =>
  [...slug].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % CARD_FILES, 7);

export async function loadCard(bridge) {
  const id = cardFile(bridge.slug);
  if (!cardFiles.has(id)) {
    const request = getJson(`data/cards/${id}.json`);
    cardFiles.set(id, request);
    request.catch(() => cardFiles.delete(id));
  }
  return (await cardFiles.get(id))[bridge.slug] ?? {};
}

/* Waterway, year, other names and facts of every bridge. Loaded the first time someone searches or opens the dashboard. */
let facts;
export function loadFacts() {
  facts ??= getJson('data/facts.json').then(list => {
    list.forEach(([waterway, built, local, alias, text, gone = ''], index) => {
      Object.assign(bridges[index], { waterway, built, local, alias, facts: text, gone });
    });
    words.clear();
  });
  return facts;
}

/** Estimates for the bridges without a known year, made by the yearly check. Only for counting, never shown as a bridge's own year. */
let estimates = null;
export function loadEstimates() {
  estimates ??= getJson('data/years.json').then(list => {
    list.forEach(([index, from, to]) => (bridges[index].estimate = { from, to }));
  });
  return estimates;
}

const words = new Map();
function searchText(bridge) {
  let text = words.get(bridge);
  if (!text) {
    text = fold(
      [
        bridge.name,
        bridge.local,
        bridge.alias,
        bridge.region,
        bridge.country,
        bridge.waterway,
        bridge.type,
        bridge.built,
        STATUSES[bridge.status].label,
        bridge.facts,
      ].join(' '),
    );
    words.set(bridge, text);
  }
  return text;
}

/* One set of filters, shared by the map, the side panel and the dashboard. */
const noFilters = () => ({
  text: '',
  country: '',
  region: '',
  carries: '',
  from: 0,
  to: 0,
  types: new Set(),
  statuses: new Set(),
  only: null, // a saved or shared list, as slug and place in the list
  viewed: '', // 'yes' or 'no': only the bridges the visitor has or hasn't opened
});

/** Bridges a signed-in visitor has opened, the last one first. */
export const viewed = new Set();

export const filters = noFilters();
export const setFilters = changes => Object.assign(filters, noFilters(), changes);

const isNarrowed = () =>
  Boolean(
    filters.text.trim() ||
    filters.country ||
    filters.region ||
    filters.carries ||
    filters.from ||
    filters.to ||
    filters.types.size ||
    filters.statuses.size ||
    filters.only,
  );
export const isFiltered = () => isNarrowed() || Boolean(filters.viewed);

/**
 * Castle drawbridges stay out of sight until something is filtered, or when `castles` asks for them.
 * Vanished bridges need the status filter, a range of years or a list that has them, or `gone`.
 * `anyView` leaves out whether the visitor has opened them.
 */
export function filterBridges({
  castles = isNarrowed(),
  gone = Boolean(filters.from || filters.to || filters.only),
  anyView = !filters.viewed,
} = {}) {
  const { country, region, carries, from, to, types: wantedTypes, statuses, only } = filters;
  const wantedWords = fold(filters.text).split(/\s+/).filter(Boolean);
  return bridges.filter(
    bridge =>
      (!only || only.has(bridge.slug)) &&
      (anyView || viewed.has(bridge.slug) === (filters.viewed === 'yes')) &&
      (statuses.size ? statuses.has(bridge.status) : gone || bridge.status !== GONE) &&
      (wantedTypes.size ? wantedTypes.has(bridge.type) : castles || !isAntique(bridge)) &&
      (!country || bridge.country === country) &&
      (!region || bridge.region === region) &&
      (!carries || bridge.carries.includes(carries)) &&
      (!from || Number(bridge.built) >= from) &&
      (!to || (bridge.built && Number(bridge.built) <= to)) &&
      wantedWords.every(word => searchText(bridge).includes(word)),
  );
}

/** Counts by a key, as [key, count] pairs. Empty keys are left out. */
export function countBy(list, key) {
  const counts = new Map();
  for (const item of list) {
    const value = key(item);
    if (value || value === 0) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts];
}
