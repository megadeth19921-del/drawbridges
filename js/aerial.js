import { el } from './dom.js';

const WIDTH = 760;
const HEIGHT = 475;
const HALF_WIDTH = 95; // meters on the ground
const EARTH_RADIUS = 6378137;
const PATIENCE = 3000; // milliseconds before the spare photo is shown

const wms = (address, layer, credit, version = '1.1.1') => ({
  credit,
  url: box =>
    `${address}SERVICE=WMS&VERSION=${version}&REQUEST=GetMap&LAYERS=${layer}&STYLES=&${version === '1.3.0' ? 'CRS' : 'SRS'}=EPSG:3857&BBOX=${box}&WIDTH=${WIDTH}&HEIGHT=${HEIGHT}&FORMAT=image/jpeg`,
});
const arcgisUrl = (address, box) =>
  `${address}?bbox=${box}&bboxSR=3857&imageSR=3857&size=${WIDTH},${HEIGHT}&format=jpg&f=image`;
const arcgis = (address, credit, spareAddress) => ({
  credit,
  url: box => arcgisUrl(address, box),
  spareUrl: spareAddress && (box => arcgisUrl(spareAddress, box)),
});

/* Keeps the box plain while a photo loads; without it browsers show a broken picture icon. */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/* National map services that let anyone show their aerial photos: country, regions (all if left out), service. */
const SOURCES = [
  [
    'United States',
    /^(?!Alaska)/,
    arcgis(
      'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage',
      'USGS and USDA',
      'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export',
    ),
  ],
  [
    'Netherlands',
    null,
    wms(
      'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?',
      'Actueel_orthoHR',
      'Beeldmateriaal.nl, CC BY 4.0',
    ),
  ],
  ['France', null, wms('https://data.geopf.fr/wms-r/wms?', 'HR.ORTHOIMAGERY.ORTHOPHOTOS', 'IGN', '1.3.0')],
  [
    'Belgium',
    /Wallon|Hainaut|Li[eè]ge|Namur|Luxembourg/,
    arcgis(
      'https://geoservices.wallonie.be/arcgis/rest/services/IMAGERIE/ORTHO_LAST/MapServer/export',
      'SPW',
    ),
  ],
  ['Belgium', null, wms('https://geo.api.vlaanderen.be/OMWRGBMRVL/wms?', 'Ortho', 'Digitaal Vlaanderen')],
  [
    'Spain',
    null,
    wms('https://www.ign.es/wms-inspire/pnoa-ma?', 'OI.OrthoimageCoverage', 'PNOA, IGN Spain, CC BY 4.0'),
  ],
  [
    'Czechia',
    null,
    wms('https://ags.cuzk.gov.cz/arcgis1/services/ORTOFOTO/MapServer/WMSServer?', '0', 'ČÚZK, CC BY 4.0'),
  ],
  ['Switzerland', null, wms('https://wms.geo.admin.ch/?', 'ch.swisstopo.swissimage', 'swisstopo')],
  [
    'Germany',
    /Lower Saxony/,
    wms('https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms?', 'ni_dop20', 'LGLN, CC BY 4.0'),
  ],
  ['Germany', /Mecklenburg/, wms('https://www.geodaten-mv.de/dienste/adv_dop?', 'mv_dop', 'GeoBasis-DE/M-V')],
  [
    'Germany',
    /Brandenburg|Berlin/,
    wms('https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms?', 'bebb_dop20c', 'GeoBasis-DE/LGB'),
  ],
  [
    'Italy',
    /Emilia/,
    wms(
      'https://servizigis.regione.emilia-romagna.it/wms/agea2020_rgb?',
      'Agea2020_RGB',
      'Regione Emilia-Romagna, AGEA 2020',
    ),
  ],
  [
    'Australia',
    /New South Wales/,
    arcgis(
      'https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export',
      'Spatial Services NSW',
    ),
  ],
];

function boxAround({ lat, lon }) {
  const latitude = (lat * Math.PI) / 180;
  const x = (EARTH_RADIUS * lon * Math.PI) / 180;
  const y = EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + latitude / 2));
  const halfWidth = HALF_WIDTH / Math.cos(latitude);
  const halfHeight = (halfWidth * HEIGHT) / WIDTH;
  return [x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight]
    .map(value => value.toFixed(1))
    .join(',');
}

/** Runs a function once the element is on screen or close to it. */
function whenNear(element, run) {
  const observer = new IntersectionObserver(
    entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      run();
    },
    { rootMargin: '400px' },
  );
  observer.observe(element);
}

/** Loads the sharp photo. If it is slow or fails, a quicker, softer one fills in until it arrives. */
function loadWithSpare(image, url, spareUrl, giveUp) {
  const sharp = new Image();
  sharp.referrerPolicy = 'no-referrer';
  let sharpFailed = false;
  let spareFailed = false;
  const showSpare = () => {
    if (image.src === BLANK) image.src = spareUrl;
  };
  const timer = setTimeout(showSpare, PATIENCE);
  image.onerror = () => {
    spareFailed = true;
    if (sharpFailed) giveUp();
  };
  sharp.onload = () => {
    clearTimeout(timer);
    image.src = url;
  };
  sharp.onerror = () => {
    clearTimeout(timer);
    sharpFailed = true;
    if (spareFailed) giveUp();
    else showSpare();
  };
  sharp.src = url;
}

/** One open aerial photo of the bridge, or null where no country service offers it. */
export function aerialPhoto(bridge) {
  const [, , source] =
    SOURCES.find(
      ([country, region]) => country === bridge.country && (!region || region.test(bridge.region)),
    ) ?? [];
  if (!source) return null;
  const image = el('img', {
    src: BLANK,
    alt: `Seen from above: ${bridge.name}`,
    decoding: 'async',
    referrerPolicy: 'no-referrer',
    width: WIDTH,
    height: HEIGHT,
  });
  const figure = el(
    'figure',
    { className: 'aerial' },
    image,
    el('figcaption', { textContent: `From above, about 600 feet across. Aerial photo: ${source.credit}` }),
  );
  const box = boxAround(bridge);
  const giveUp = () => figure.remove();
  whenNear(figure, () => {
    if (source.spareUrl) {
      loadWithSpare(image, source.url(box), source.spareUrl(box), giveUp);
    } else {
      image.onerror = giveUp;
      image.src = source.url(box);
    }
  });
  return figure;
}
