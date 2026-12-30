import { findBridge, viewed } from './bridges.js';

/* The bridges somebody saved to their account. Only the website has accounts, any other copy never loads this. */
const PENDING = 'drawbridges-save';
const PENDING_TIME = 15 * 60_000;
const RETRY_TIME = 60_000;

const account = () => import('/a/account.js');
const listeners = [];

let person = null;
let counted = false; // once the viewed bridges are known
let slugs = [];
const unsent = new Set(); // viewed, but not on the account yet
let sending = false;
let retry;
export let link = '';

export const isSignedIn = () => Boolean(person);
export const accountEmail = () => person?.email ?? '';
export const isSaved = bridge => slugs.includes(bridge.slug);
/** The saved bridges as slug and place in the list, the last one saved first. */
export const savedList = () => toList(slugs);
export const toList = wanted => new Map(wanted.filter(slug => findBridge(slug)).map((slug, index) => [slug, index]));
export const onSaved = run => listeners.push(run);
const tellAll = () => listeners.forEach(run => run());

/* Signing in with Google leaves the page. The bridge that started it is saved on the way back. */
function remember(bridge) {
  try {
    if (bridge) sessionStorage.setItem(PENDING, `${bridge.slug} ${Date.now()}`);
    else sessionStorage.removeItem(PENDING);
  } catch {
    /* Then it takes one more press. */
  }
}
function remembered() {
  try {
    const [slug, time] = (sessionStorage.getItem(PENDING) ?? '').split(' ');
    return Date.now() - time < PENDING_TIME ? findBridge(slug) : undefined;
  } catch {
    return undefined;
  }
}

export async function loadSaved() {
  const { call, me } = await account();
  person = (await me()).person;
  if (person) {
    const [saved, seen] = await Promise.all([call('saved'), call('viewed').catch(() => ({ slugs: [] }))]);
    viewed.clear();
    for (const slug of [...unsent, ...seen.slugs]) viewed.add(slug);
    counted = true;
    slugs = saved.bridges.map(({ slug }) => slug);
    link = saved.link;
    const waiting = remembered();
    remember(null);
    if (waiting && !isSaved(waiting)) await setSaved(waiting, true).catch(() => {});
  }
  tellAll();
}

/** Counts a bridge as viewed. Only for people who are signed in. True when it's a new one. */
export function setViewed(bridge) {
  if (!person || !counted || viewed.has(bridge.slug)) return false;
  const before = [...viewed];
  viewed.clear();
  for (const slug of [bridge.slug, ...before]) viewed.add(slug);
  unsent.add(bridge.slug);
  tellAll();
  sendViewed();
  return true;
}

/** Sends them one at a time. What the server doesn't take stays counted here and goes again a minute later. */
async function sendViewed() {
  if (sending) return;
  sending = true;
  clearTimeout(retry);
  for (const slug of unsent) {
    unsent.delete(slug);
    try {
      const { call } = await account();
      await call('viewed', { slug });
    } catch {
      unsent.add(slug);
      retry = setTimeout(sendViewed, RETRY_TIME);
      break;
    }
  }
  sending = false;
}

/** Shows at once. If the server says no, it goes back. */
export async function setSaved(bridge, on) {
  const before = slugs;
  slugs = slugs.filter(slug => slug !== bridge.slug);
  if (on) slugs.unshift(bridge.slug);
  tellAll();
  try {
    const { call } = await account();
    await call('saved', { slug: bridge.slug, on });
  } catch (error) {
    slugs = before;
    tellAll();
    throw error;
  }
}

export async function shareSaved(on) {
  const { call } = await account();
  ({ link } = await call('saved/share', { on }));
  tellAll();
  return link;
}

/** Asks for an email address or a Google account, then runs `next`. With a bridge, that one is saved right after. */
export async function signIn(bridge, next = () => {}) {
  const { fill, me, openSignIn } = await account();
  remember(bridge);
  const { google, person: known } = await me();
  if (known) {
    await loadSaved(); // the page was still finding out who this is
    return next();
  }
  openSignIn({
    title: bridge ? 'Save this bridge' : 'Saved bridges',
    about: "Sign in to save bridges, share your list and keep track of the ones you've viewed. New here? Signing in makes your account.",
    google,
    passkey: true,
    async done() {
      await fill();
      await loadSaved();
      next();
    },
  });
}

export async function loadShared(id) {
  const response = await fetch(`/api/list?id=${id}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(String(response.status));
  return toList((await response.json()).slugs);
}
