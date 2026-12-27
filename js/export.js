import { isAntique } from './bridges.js';
import { el } from './dom.js';
import { CARRIES, GONE, STATUSES, typeName } from './kinds.js';

/* Files with a list of bridges: a spreadsheet, and a map file for Google Earth and Google My Maps. */
export const statusName = bridge => (isAntique(bridge) && bridge.status !== GONE ? '' : STATUSES[bridge.status].label);

function give(text, type, download) {
  const href = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href, download }).click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

/* A leading quote keeps spreadsheets from reading a name as a formula. */
function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const COLUMNS = [
  ['Name', bridge => bridge.name],
  ['Type', bridge => bridge.type],
  ['Status', bridge => statusName(bridge) || 'Antique'],
  ['Region', bridge => bridge.region],
  ['Country', bridge => bridge.country],
  ['Crosses', bridge => bridge.waterway],
  ['Built', bridge => bridge.built],
  ['Carries', bridge => [...bridge.carries].map(key => CARRIES[key]).join(' and ')],
  ['Details', bridge => bridge.facts],
  ['Latitude', bridge => bridge.lat],
  ['Longitude', bridge => bridge.lon],
];

export function downloadCsv(bridges, name) {
  const lines = bridges.map(bridge => COLUMNS.map(([, value]) => csvCell(value(bridge))).join(','));
  const header = COLUMNS.map(([title]) => title).join(',');
  give(`\ufeff${[header, ...lines].join('\r\n')}`, 'text/csv', `${name}.csv`);
}

const xml = text => String(text).replace(/[&<>"']/g, sign => `&#${sign.charCodeAt(0)};`);

/** `address` gives the page of a bridge. */
export function downloadKml(bridges, name, address) {
  const places = bridges.map(bridge => {
    const lines = [
      typeName(bridge.type),
      statusName(bridge),
      bridge.waterway && `Crosses: ${bridge.waterway}`,
      bridge.built && `Built: ${bridge.built}`,
      bridge.facts,
      address(bridge),
    ].filter(Boolean);
    return `<Placemark><name>${xml(bridge.name)}</name><description>${xml(lines.join('\n'))}</description><Point><coordinates>${bridge.lon},${bridge.lat}</coordinates></Point></Placemark>`;
  });
  give(
    `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Drawbridges</name>\n${places.join('\n')}\n</Document></kml>\n`,
    'application/vnd.google-earth.kml+xml',
    `${name}.kml`,
  );
}
