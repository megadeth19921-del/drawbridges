import { bridges, isStanding } from './bridges.js';
import { byId, el, icon } from './dom.js';
import {
  dotColor,
  ringColor,
  LIKELY_NOT_WORKING,
  LIKELY_WORKING,
  NOT_CONFIRMED,
  NOT_WORKING,
  STATUSES,
  WORKING,
} from './kinds.js';

const MAPLIBRE = 'vendor/maplibre-gl-5.24.1/maplibre-gl';
const WORLD = [
  [-128, -44],
  [153, 67],
];
const RINGS = [NOT_CONFIRMED, LIKELY_WORKING, LIKELY_NOT_WORKING];
const TILES = 'openmaptiles';
const TILE_WAIT = 6000;
const CREDIT_TIME = 5000;
const CREDIT_OPEN = 'maplibregl-compact-show';

const collection = features => ({ type: 'FeatureCollection', features });

const features = bridges.map(bridge => ({
  type: 'Feature',
  properties: {
    index: bridge.index,
    status: bridge.status,
    color: dotColor(bridge),
    ring: ringColor(bridge),
  },
  geometry: { type: 'Point', coordinates: [bridge.lon, bridge.lat] },
}));

const byZoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const ringOr = (ring, dot) => ['match', ['get', 'status'], RINGS, ring, dot];

const DOTS = {
  id: 'dots',
  type: 'circle',
  source: 'bridges',
  layout: {
    'circle-sort-key': [
      'match',
      ['get', 'status'],
      WORKING,
      5,
      LIKELY_WORKING,
      4,
      NOT_WORKING,
      3,
      LIKELY_NOT_WORKING,
      2,
      NOT_CONFIRMED,
      1,
      0,
    ],
  },
  paint: {
    'circle-color': ringOr('#17131c', ['get', 'color']),
    'circle-radius': byZoom(1, 2, 4, 3, 8, 5, 13, 8, 17, 11),
    'circle-stroke-color': ringOr(['get', 'ring'], '#0f0d12'),
    'circle-stroke-width': byZoom(1, ringOr(1, 0), 6, ringOr(1.8, 1), 14, ringOr(3.5, 2)),
  },
};

const SELECTED = {
  id: 'selected',
  type: 'circle',
  source: 'selected',
  paint: {
    'circle-color': ['get', 'color'],
    'circle-radius': byZoom(1, 6, 13, 11, 17, 14),
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 3,
  },
};

function loadMapLibre() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${MAPLIBRE}.js`;
    script.onload = () => resolve(window.maplibregl);
    script.onerror = reject;
    document.head.append(script);
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = `${MAPLIBRE}.css`;
    document.head.append(sheet);
  });
}

/** OpenStreetMap asks that its credit stays open for five seconds, or until the map is used. */
function foldCredit(map) {
  const credit = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  let timer;
  const fold = () => {
    clearTimeout(timer);
    credit.classList.remove(CREDIT_OPEN);
  };
  const watcher = new MutationObserver(() => {
    if (!credit.classList.contains(CREDIT_OPEN)) return;
    watcher.disconnect();
    timer = setTimeout(fold, CREDIT_TIME);
  });
  watcher.observe(credit, { attributeFilter: ['class'] });
  for (const use of ['click', 'wheel', 'touchstart']) map.once(use, fold);
}

/** Coastlines and borders, drawn only when the street map cannot be reached. */
async function drawCoastlines(map) {
  const land = await fetch('data/land.json').then(response => response.json());
  const add = (id, type, paint) => {
    map.addSource(id, { type: 'geojson', data: land[id] });
    map.addLayer({ id, type, source: id, paint }, 'dots');
  };
  add('land', 'fill', { 'fill-color': '#211c29' });
  add('lakes', 'fill', { 'fill-color': '#19202f' });
  add('borders', 'line', { 'line-color': '#4a4258', 'line-width': 0.8 });
  map.setPaintProperty('background', 'background-color', '#19202f');
  byId('map-note').textContent =
    "The street map isn't loading right now, so only coastlines and borders are showing.";
  byId('map-note').hidden = false;
}

/** Starts the map. `onPick` gets the bridge that was clicked, `onLook` the spot that was right-clicked. */
export async function createMap({ onPick, onLook, onHover, onMove }) {
  const maplibregl = await loadMapLibre();
  const map = new maplibregl.Map({
    container: 'map',
    style: 'data/style.json',
    bounds: WORLD,
    maxZoom: 19,
    dragRotate: false,
    pitchWithRotate: false,
    fadeDuration: 0,
    pixelRatio: Math.min(devicePixelRatio, 2),
    attributionControl: { compact: true },
  });
  map.touchZoomRotate.disableRotation();
  foldCredit(map);
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

  const world = el(
    'button',
    { title: 'Whole world', onclick: () => map.fitBounds(WORLD, { duration: 900 }) },
    icon('world'),
  );
  world.setAttribute('aria-label', 'Whole world');
  document.querySelector('.maplibregl-ctrl-group').append(world);

  await map.once('style.load');
  map.addSource('bridges', {
    type: 'geojson',
    data: collection(features.filter(({ properties }) => isStanding(bridges[properties.index]))),
    buffer: 8,
    tolerance: 0,
    maxzoom: 12,
  });
  map.addSource('selected', { type: 'geojson', data: collection([]) });
  map.addLayer(DOTS);
  map.addLayer(SELECTED);

  /*
   * The street map comes from another server. Until its first tiles arrive, the style shows rough continents.
   * If it does not answer, the site draws its own coastlines.
   */
  let streets = 'waiting';
  const hideRoughSea = () => map.setLayoutProperty('sea', 'visibility', 'none');
  const giveUpOnStreets = () => {
    if (streets !== 'waiting') return;
    streets = 'missing';
    hideRoughSea();
    drawCoastlines(map);
  };
  setTimeout(giveUpOnStreets, TILE_WAIT);
  map.on('sourcedata', ({ sourceId, sourceDataType }) => {
    if (sourceId !== TILES || sourceDataType !== 'metadata' || streets !== 'waiting') return;
    streets = 'loaded';
    map.once('idle', hideRoughSea);
  });
  map.on('error', ({ sourceId }) => {
    if (sourceId === TILES) giveUpOnStreets();
  });

  /* The timelapse draws its own dots, on a sheet over the map, because they change many times a second. */
  let overlay = null;
  const sheet = el('canvas', { className: 'sheet' });
  function paint() {
    if (!overlay) return;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const scale = map.getPixelRatio();
    if (sheet.width !== Math.round(width * scale) || sheet.height !== Math.round(height * scale)) {
      sheet.width = Math.round(width * scale);
      sheet.height = Math.round(height * scale);
    }
    const context = sheet.getContext('2d');
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    const zoom = map.getZoom();
    const world = 512 * 2 ** zoom;
    const middle = maplibregl.MercatorCoordinate.fromLngLat(map.getCenter());
    const place = bridge => {
      bridge.spot ??= maplibregl.MercatorCoordinate.fromLngLat(bridge);
      let x = bridge.spot.x - middle.x;
      x -= Math.round(x);
      return { x: x * world + width / 2, y: (bridge.spot.y - middle.y) * world + height / 2 };
    };
    overlay.draw({ context, width, height, zoom, place });
  }
  map.on('render', paint);

  function bridgeAt(point, reach) {
    if (overlay) return overlay.pick(point, reach);
    const box = [
      [point.x - reach, point.y - reach],
      [point.x + reach, point.y + reach],
    ];
    let nearest = null;
    let shortest = Infinity;
    for (const { properties } of map.queryRenderedFeatures(box, { layers: ['dots'] })) {
      const bridge = bridges[properties.index];
      const spot = map.project([bridge.lon, bridge.lat]);
      const distance = Math.hypot(spot.x - point.x, spot.y - point.y);
      if (distance < shortest) [nearest, shortest] = [bridge, distance];
    }
    return nearest;
  }

  const tip = byId('tip');
  let visitor = null;
  map.on('click', event => {
    const bridge = bridgeAt(event.point, event.originalEvent.pointerType === 'touch' ? 16 : 7);
    if (bridge) onPick(bridge);
  });
  map.on('contextmenu', event => {
    event.preventDefault();
    tip.hidden = true;
    const { lat, lng: lon } = event.lngLat.wrap();
    onLook(bridgeAt(event.point, 10) ?? { name: 'This spot', lat, lon, country: '' });
  });
  let pointedAt = null;
  if (matchMedia('(hover: hover)').matches) {
    map.on('mousemove', ({ point }) => {
      const bridge = bridgeAt(point, 4);
      map.getCanvas().style.cursor = bridge ? 'pointer' : '';
      tip.hidden = !bridge;
      if (!bridge) return;
      if (bridge !== pointedAt) onHover(bridge);
      pointedAt = bridge;
      tip.textContent = overlay
        ? overlay.label(bridge)
        : bridge.status === WORKING
          ? bridge.name
          : `${bridge.name} (${STATUSES[bridge.status].label.toLowerCase()})`;
      tip.style.left = `${point.x}px`;
      tip.style.top = `${point.y}px`;
    });
  }
  map.on('movestart', () => {
    tip.hidden = true;
  });
  map.on('moveend', onMove);

  return {
    paint,
    zoom: () => map.getZoom(),
    overlay(next) {
      overlay = next;
      tip.hidden = true;
      map.setLayoutProperty('dots', 'visibility', next ? 'none' : 'visible');
      if (next) map.getCanvas().after(sheet);
      else sheet.remove();
      paint();
    },
    inView(list) {
      const bounds = map.getBounds();
      return list.filter(({ lon, lat }) => bounds.contains([lon, lat]));
    },
    show: list => map.getSource('bridges').setData(collection(list.map(bridge => features[bridge.index]))),
    showWorld: () => map.fitBounds(WORLD, { duration: 900 }),
    select(bridge) {
      map.getSource('selected').setData(collection(bridge ? [features[bridge.index]] : []));
    },
    goTo(bridge) {
      map.flyTo({
        center: [bridge.lon, bridge.lat],
        zoom: Math.max(map.getZoom(), streets === 'missing' ? 8 : 14),
        speed: 2.4,
      });
    },
    zoomIn(bridge) {
      map.flyTo({ center: [bridge.lon, bridge.lat], zoom: Math.max(15.5, map.getZoom() + 1) });
    },
    fit(list) {
      const bounds = new maplibregl.LngLatBounds();
      list.forEach(({ lon, lat }) => bounds.extend([lon, lat]));
      map.fitBounds(bounds, { padding: 50, maxZoom: 13, duration: 900 });
    },
    /** Marks where the visitor is and shows the bridges around. Without a spot the mark goes away. */
    showVisitor(spot, list = []) {
      visitor?.remove();
      visitor = null;
      if (!spot) return;
      const mark = el('div', { className: 'visitor' }, el('span', { textContent: 'You' }));
      visitor = new maplibregl.Marker({ element: mark }).setLngLat([spot.lon, spot.lat]).addTo(map);
      this.fit([spot, ...list]);
    },
  };
}
