import { el, fold, newTab } from './dom.js';

const COMMONS = 'https://commons.wikimedia.org';
const COMMONS_API = `${COMMONS}/w/api.php?origin=*&format=json&formatversion=2&action=query&prop=imageinfo|coordinates|categories&cllimit=300&iiprop=url|size|extmetadata|mime&iiextmetadatafilter=Artist|LicenseShortName|DateTimeOriginal&iiurlwidth=960`;
const PANORAMAX = 'https://api.panoramax.xyz';

const MOVABLE =
  /swing|bascul|lift|draw ?bridge|movable|moveable|klapp|dreh|hubbr|draaib|ophaal|hefbr|tournant|levant|levis|levadi|girato|girevol|pontoon|floating bridge|развод|понтон|наплав|可動|öppningsbar|zwodz/i;
const BRIDGE = /bridge|brug|br[uü]cke|pont|ponte|puente|bro\b|most|мост|橋|桥/i;
const POOR_PICTURE = /plaque|interior|sign|demolish|18\d\d/i;
const OPEN_LICENSE = /CC|Public|PD/i;
const COMMON_WORDS =
  /^(bridge|bascule|swing|railway|railroad|movable|drawbridge|street|avenue|river|canal|eastbound|westbound|northbound|southbound)$/;

const getJson = url => fetch(url).then(response => response.json());
const plainText = html =>
  new DOMParser()
    .parseFromString(html ?? '', 'text/html')
    .body.textContent.trim()
    .slice(0, 80);

/** Wikimedia also keeps a 500 pixel version, which is enough for ordinary screens and loads much faster. */
function setSource(image, src) {
  image.sizes = '400px';
  if (src.includes('/960px-')) image.srcset = `${src.replace('/960px-', '/500px-')} 500w, ${src} 960w`;
  image.src = src;
}

/** Starts loading a photo that is likely to be opened next. */
export const preparePhoto = photo => photo && setSource(new Image(), photo.src);

/** The width and height hold the picture's place on the card before it has loaded. */
function figure(bridge, { src, width, height }, ...caption) {
  const image = el('img', { alt: `Photo of ${bridge.name}`, decoding: 'async', width, height });
  const node = el('figure', {}, image, el('figcaption', {}, ...caption));
  image.onerror = () => node.remove();
  setSource(image, src);
  return node;
}

function commonsFigure(bridge, picture, title) {
  const { file, author, license, year } = picture;
  const page = `${COMMONS}/wiki/File:${encodeURIComponent(file.replaceAll(' ', '_'))}`;
  return figure(
    bridge,
    picture,
    newTab(page, year ? `${title}, ${year}` : title),
    ` by ${author || 'unknown'}, ${license}, Wikimedia Commons`,
  );
}

/** The photo picked for this bridge, or null if there is none. */
export const chosenPhoto = (bridge, photo) => (photo ? commonsFigure(bridge, photo, 'Photo') : null);

/** Picks the picture taken nearby that most likely shows the bridge, judged by its title, categories and distance. */
async function nearbyPhoto(bridge, alias = '') {
  const { query } = await getJson(
    `${COMMONS_API}&generator=geosearch&ggscoord=${bridge.lat}|${bridge.lon}&ggsradius=120&ggsnamespace=6&ggslimit=40&colimit=40`,
  );
  const names = fold(`${bridge.name} ${alias}`)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(word => word.length > 4 && !COMMON_WORDS.test(word));
  const score = page => {
    const info = page.imageinfo?.[0];
    if (
      !info ||
      !/jpeg/.test(info.mime) ||
      !OPEN_LICENSE.test(info.extmetadata?.LicenseShortName?.value ?? '')
    )
      return 0;
    const text = fold([page.title, ...(page.categories ?? []).map(category => category.title)].join(' '));
    const [place] = page.coordinates ?? [];
    const meters = place
      ? Math.hypot(
          place.lat - bridge.lat,
          (place.lon - bridge.lon) * Math.cos((bridge.lat * Math.PI) / 180),
        ) * 111320
      : 120;
    return (
      (names.some(name => text.includes(name)) ? 5 : 0) +
      (MOVABLE.test(text) ? 3 : 0) +
      (BRIDGE.test(page.title) ? 1.5 : 0) -
      (POOR_PICTURE.test(page.title) ? 3 : 0) -
      meters / 40
    );
  };
  const [best] = (query?.pages ?? [])
    .map(page => [score(page), page])
    .filter(([points]) => points > 3)
    .sort((a, b) => b[0] - a[0]);
  if (!best) return null;
  const [, { title, imageinfo }] = best;
  const [{ thumburl, thumbwidth, thumbheight, extmetadata }] = imageinfo;
  const picture = {
    src: thumburl,
    width: thumbwidth,
    height: thumbheight,
    file: title.replace(/^File:/, ''),
    author: plainText(extmetadata.Artist?.value),
    license: extmetadata.LicenseShortName.value,
    year: plainText(extmetadata.DateTimeOriginal?.value).match(/\b(18|19|20)\d\d\b/)?.[0],
  };
  return commonsFigure(bridge, picture, 'Photo taken here');
}

async function streetPhoto(bridge) {
  const { features } = await getJson(
    `${PANORAMAX}/api/search?place_position=${bridge.lon},${bridge.lat}&place_distance=0-45&limit=1`,
  );
  const [picture] = features ?? [];
  if (!picture) return null;
  const { datetime = '', license = 'open license' } = picture.properties;
  const author = picture.providers?.at(-1)?.name ?? 'contributor';
  return figure(
    bridge,
    { src: picture.assets.sd.href, width: 4, height: 3 },
    `Street-level picture near the bridge, ${datetime.slice(0, 4)}. `,
    newTab(`${PANORAMAX}/#focus=pic&pic=${picture.id}`, 'Panoramax'),
    `, ${author}, ${license}`,
  );
}

/** Looks for a free picture taken at the bridge. Used when no photo has been picked for it. */
export async function findPhoto(bridge, alias) {
  try {
    return (await nearbyPhoto(bridge, alias)) || (await streetPhoto(bridge));
  } catch {
    return null;
  }
}
