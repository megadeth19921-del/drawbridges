import { icon, newTab } from './dom.js';

const GOOGLE = 'https://www.google.com/maps';
const PREVIEW = 'https://streetviewpixels-pa.googleapis.com/v1/thumbnail?cb_client=maps_sv.tactile&w=16&h=16';
const BLANK_SIZE = 300; // Google answers with a black picture of about 160 bytes where it has nothing.

const CLOSER_SPOT_WAIT = 120; // A spot closer to the bridge may answer a moment later.

const YANDEX_FIRST = [
  'Russia',
  'Belarus',
  'Kazakhstan',
  'Georgia',
  'Armenia',
  'Azerbaijan',
  'Uzbekistan',
  'Kyrgyzstan',
  'Moldova',
  'Tajikistan',
  'Mongolia',
];
const YANDEX_TOO = ['Turkey', 'Ukraine'];

/* Spots to look from: the bridge itself, then a ring at 200 and 460 feet, each facing the bridge. */
const RING = [
  [0, 0],
  [60, 0],
  [60, 90],
  [60, 180],
  [60, 270],
  [140, 45],
  [140, 135],
  [140, 225],
  [140, 315],
];

function spotAround({ lat, lon }, [meters, bearing]) {
  const angle = (bearing * Math.PI) / 180;
  const metersPerDegree = 111320;
  return {
    lat: (lat + (meters * Math.cos(angle)) / metersPerDegree).toFixed(6),
    lon: (lon + (meters * Math.sin(angle)) / (metersPerDegree * Math.cos((lat * Math.PI) / 180))).toFixed(6),
    heading: meters ? (bearing + 180) % 360 : 0,
  };
}

async function hasPicture({ lat, lon }) {
  const response = await fetch(`${PREVIEW}&ll=${lat},${lon}`, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`Street view check: ${response.status}`);
  return (await response.blob()).size > BLANK_SIZE;
}

/**
 * Asks Google which spots around a bridge have street view, official or taken by a user.
 * `first` answers as soon as one is known, `all` once every spot has answered. Without any, `first` is null and
 * the list is empty. If Google cannot be asked, `checked` is false and every spot is returned.
 */
const searches = new Map();
function searchAround(place) {
  const key = `${place.lat},${place.lon}`;
  if (!searches.has(key)) searches.set(key, search(place));
  return searches.get(key);
}

function search(place) {
  const spots = RING.map(step => spotAround(place, step));
  const covered = new Set();
  const checks = spots.map(async spot => {
    if (await hasPicture(spot)) covered.add(spot);
  });
  const nearest = () => spots.find(spot => covered.has(spot));

  const all = Promise.allSettled(checks).then(results => {
    const checked = covered.size > 0 || results.every(({ status }) => status === 'fulfilled');
    return { checked, spots: checked ? spots.filter(spot => covered.has(spot)) : spots };
  });
  const found = checks.map(async (check, index) => {
    await check;
    if (!covered.has(spots[index])) throw new Error('No street view');
  });
  const first = Promise.any(found).then(
    async () => {
      await new Promise(resolve => setTimeout(resolve, CLOSER_SPOT_WAIT));
      return nearest();
    },
    async () => (await all).spots[0] ?? null,
  );
  return { first, all };
}

export const findStreetView = place => searchAround(place).all;
export const findFirstSpot = place => searchAround(place).first;

/** Opens the connections to Google early, so its views start sooner. */
export function warmUp() {
  if (document.head.querySelector('[data-warm]')) return;
  for (const host of ['www.google.com', 'maps.googleapis.com', 'maps.gstatic.com']) {
    const link = document.createElement('link');
    Object.assign(link, { rel: 'preconnect', href: `https://${host}` });
    link.dataset.warm = '';
    document.head.append(link);
  }
}

export const streetFrame = ({ lat, lon, heading }) =>
  `${GOOGLE}?layer=c&cbll=${lat},${lon}&cbp=11,${heading},0,0,0&source=embed&output=svembed`;
export const streetPage = ({ lat, lon, heading = 0 }) =>
  `${GOOGLE}/@?api=1&map_action=pano&viewpoint=${lat},${lon}&heading=${heading}`;
export const aerialFrame = ({ lat, lon }) =>
  `${GOOGLE}?ll=${lat},${lon}&q=${lat},${lon}&t=k&z=19&output=embed`;
export const aerialPage = ({ lat, lon }) =>
  `${GOOGLE}/@?api=1&map_action=map&center=${lat},${lon}&zoom=19&basemap=satellite`;

const SERVICES = {
  google: place => ['street', 'Street View', streetPage(place)],
  yandex: ({ lat, lon }) => [
    'street',
    'Yandex',
    `https://yandex.com/maps/?ll=${lon},${lat}&z=17&l=stv,sta&panorama%5Bpoint%5D=${lon},${lat}&panorama%5Bdirection%5D=0,0&panorama%5Bspan%5D=110,60`,
  ],
  baidu({ lat, lon, name }) {
    const title = encodeURIComponent(name);
    return [
      'street',
      'Baidu',
      `https://api.map.baidu.com/marker?location=${lat},${lon}&title=${title}&content=${title}&output=html&coord_type=wgs84&src=kevinkrzynowek.drawbridges`,
    ];
  },
  kakao: ({ lat, lon }) => ['street', 'Kakao', `https://map.kakao.com/link/roadview/${lat},${lon}`],
  mapillary: ({ lat, lon }) => [
    'photos',
    'Mapillary',
    `https://www.mapillary.com/app/?lat=${lat}&lng=${lon}&z=17`,
  ],
  satellite: place => ['satellite', 'Satellite', aerialPage(place)],
  osm: ({ lat, lon }) => [
    'map',
    'Street map',
    `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`,
  ],
};

function servicesFor(country) {
  if (country === 'China') return ['baidu', 'google', 'mapillary'];
  if (country === 'South Korea') return ['kakao', 'google'];
  if (country === 'North Korea') return ['google'];
  if (YANDEX_FIRST.includes(country)) return ['yandex', 'google', 'mapillary'];
  if (YANDEX_TOO.includes(country)) return ['google', 'yandex', 'mapillary'];
  return ['google', 'mapillary'];
}

/** Links to every service with a view of the bridge, the best one for its country first. */
export const serviceLinks = place =>
  [...servicesFor(place.country), 'satellite', 'osm'].map(service => {
    const [symbol, title, href] = SERVICES[service](place);
    const link = newTab(href, icon(symbol), title);
    link.dataset.service = service;
    return link;
  });

/** Turns a link off without moving the others. */
export function markMissing(link) {
  if (!link) return;
  link.removeAttribute('href');
  link.title = 'No street view here';
}

export function localStreetView(place) {
  const [service] = servicesFor(place.country);
  if (service === 'google') return null;
  const [symbol, title, href] = SERVICES[service](place);
  return newTab(href, icon(symbol), title);
}
