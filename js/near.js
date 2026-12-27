import { bridges, isStanding } from './bridges.js';
import { diagram } from './diagram.js';
import { byId, el, icon, number } from './dom.js';
import { dotColor, STATUSES, typeName, WORKING } from './kinds.js';

const ENOUGH = 5;
const LISTED = 60;
const EARTH_RADIUS = 6371;
const REACHES = [1, 5, 10, 25, 50, 100, 250];

/* Miles where road signs use them, kilometers elsewhere */
const inMiles = /-(US|GB|LR)$/i.test(navigator.language) || navigator.language === 'en';
const UNIT = inMiles ? 1.609344 : 1;
const radians = degrees => (degrees * Math.PI) / 180;

function distance(a, b) {
  const across = Math.sin(radians(b.lat - a.lat) / 2) ** 2;
  const along = Math.sin(radians(b.lon - a.lon) / 2) ** 2;
  const share = across + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * along;
  return (2 * EARTH_RADIUS * Math.asin(Math.sqrt(share))) / UNIT;
}

const reachName = reach => {
  if (reach === 1) return inMiles ? 'a mile' : 'a kilometer';
  return `${reach} ${inMiles ? 'miles' : 'kilometers'}`;
};
const short = far => `${far < 10 ? far.toFixed(1) : number(Math.round(far))} ${inMiles ? 'mi' : 'km'}`;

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

/** Fills the panel with the bridges around a spot and returns the ones within reach. */
export function showNear(spot, { onBack, onPick, onPoint }) {
  const byDistance = bridges
    .filter(isStanding)
    .map(bridge => [distance(spot, bridge), bridge])
    .sort((a, b) => a[0] - b[0]);
  const reach = REACHES.find(limit => byDistance[ENOUGH - 1][0] <= limit);
  const inReach = reach ? byDistance.filter(([far]) => far <= reach) : byDistance.slice(0, ENOUGH);
  const working = inReach.filter(([, { status }]) => status === WORKING).length;
  const title = reach
    ? `${number(inReach.length)} drawbridges within ${reachName(reach)}`
    : 'Closest drawbridges to you';
  const cut = inReach.length > LISTED ? `These are the closest ${LISTED}.` : 'Closest first.';

  byId('near').replaceChildren(
    el('div', { className: 'bar' }, el('button', { onclick: onBack }, icon('back'), 'Back')),
    el('h2', { textContent: title }),
    el('p', {
      textContent: `${number(working)} of them still ${working === 1 ? 'opens' : 'open'} for boats. ${cut}`,
    }),
    el(
      'ul',
      {},
      ...inReach.slice(0, LISTED).map(([far, bridge]) => {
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
      }),
    ),
  );
  return inReach.map(([, bridge]) => bridge);
}
