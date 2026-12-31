import { bridges, isStanding } from './bridges.js';
import { diagram } from './diagram.js';
import { byId, el, icon, number } from './dom.js';
import { dotColor, STATUSES, typeName, WORKING } from './kinds.js';

const ENOUGH = 5;
const LISTED = 300;
const EARTH_RADIUS = 6371;
const REACHES = [1, 5, 10, 25, 50, 100, 250, 500];

/* Miles where road signs use them, kilometers elsewhere */
const inMiles = /-(US|GB|LR)$/i.test(navigator.language) || navigator.language === 'en';
const UNIT = inMiles ? 1.609344 : 1;
const radians = degrees => (degrees * Math.PI) / 180;

export function distance(a, b) {
  const across = Math.sin(radians(b.lat - a.lat) / 2) ** 2;
  const along = Math.sin(radians(b.lon - a.lon) / 2) ** 2;
  const share = across + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * along;
  return (2 * EARTH_RADIUS * Math.asin(Math.sqrt(share))) / UNIT;
}

const reachName = reach => {
  if (reach === 1) return inMiles ? 'a mile' : 'a kilometer';
  return `${reach} ${inMiles ? 'miles' : 'kilometers'}`;
};
export const short = far => `${far < 10 ? far.toFixed(1) : number(Math.round(far))} ${inMiles ? 'mi' : 'km'}`;

/** Asks the browser where the visitor is. Nothing is kept or sent to this site. */
export function findMe() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      reject,
      { timeout: 10000, maximumAge: 300000 },
    );
  });
}

/** Fills the panel with the bridges around a spot. It starts at the shortest distance with a few of them, and the slider
    changes it. Calls onReach with the bridges within reach each time the visitor picks a distance. */
export function showNear(spot, { onBack, onPick, onPoint, onReach }) {
  const byDistance = bridges
    .filter(isStanding)
    .map(bridge => [distance(spot, bridge), bridge])
    .sort((a, b) => a[0] - b[0]);
  const within = reach => (reach ? byDistance.filter(([far]) => far <= reach) : byDistance.slice(0, ENOUGH));
  const start = REACHES.findIndex(limit => byDistance[ENOUGH - 1][0] <= limit);
  const title = el('h2');
  const about = el('p');
  const list = el('ul');
  const slider = el('input', {
    type: 'range',
    max: REACHES.length - 1,
    value: start,
    hidden: start < 0,
    ariaLabel: `Distance in ${inMiles ? 'miles' : 'kilometers'}`,
  });

  const row = ([far, bridge]) => {
    const status = bridge.status === WORKING ? '' : `, ${STATUSES[bridge.status].label.toLowerCase()}`;
    const drawing = diagram(bridge.type);
    drawing.style.setProperty('--color', dotColor(bridge));
    return el(
      'li',
      {},
      el(
        'button',
        { onclick: () => onPick(bridge), onpointerenter: () => onPoint(bridge) },
        drawing,
        el(
          'span',
          {},
          el('b', { textContent: bridge.name }),
          el('small', { textContent: typeName(bridge.type) + status }),
        ),
        el('small', { textContent: short(far) }),
      ),
    );
  };

  /** Draws the list for one distance and returns the bridges within it. */
  const draw = reach => {
    const found = within(reach);
    const working = found.filter(([, { status }]) => status === WORKING).length;
    const count = `${found.length ? number(found.length) : 'No'} ${found.length === 1 ? 'drawbridge' : 'drawbridges'}`;
    title.textContent = reach ? `${count} within ${reachName(reach)}` : 'Closest drawbridges to you';
    about.hidden = !found.length;
    about.textContent = `${number(working)} of them still ${working === 1 ? 'opens' : 'open'} for boats. ${
      found.length > LISTED ? `These are the closest ${LISTED}.` : 'Closest first.'
    }`;
    list.replaceChildren(...found.slice(0, LISTED).map(row));
    if (reach) slider.ariaValueText = reachName(reach);
    return found.map(([, bridge]) => bridge);
  };

  let found = draw(REACHES[start]);
  slider.addEventListener('input', () => (found = draw(REACHES[slider.value])));
  slider.addEventListener('change', () => onReach(found));
  byId('near').replaceChildren(
    el('div', { className: 'bar' }, el('button', { onclick: onBack }, icon('back'), 'Back')),
    title,
    slider,
    about,
    list,
  );
  return found;
}
