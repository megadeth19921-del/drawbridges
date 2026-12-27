/* Small moving drawings of how each kind of bridge opens. */
const WATER = '<rect class="water" y="56" width="112" height="16"/>';
const BANKS = '<path class="land" d="M0 44h24v28H0zM88 44h24v28H88z"/>';
const FROM_ABOVE =
  '<rect class="water" width="112" height="72"/><path class="land" d="M0 0h20v72H0zM92 0h20v72H92z"/>';

const DRAWINGS = {
  Bascule: `${WATER}${BANKS}<rect class="span leaf-left" x="24" y="38" width="32" height="6"/><rect class="span leaf-right" x="56" y="38" width="32" height="6"/>`,
  'Rolling bascule': `${WATER}${BANKS}<path class="span leaf-rolling" d="M12 38h76v6H34a11 11 0 0 1-22 0z"/>`,
  Swing: `${FROM_ABOVE}<rect class="span turning" x="20" y="31" width="72" height="10"/><circle class="light" cx="56" cy="36" r="8"/>`,
  Lift: `${WATER}${BANKS}<path class="frame" d="M20 8h5v38h-5zM87 8h5v38h-5z"/><rect class="span rising" x="25" y="38" width="62" height="6"/>`,
  Table: `<g class="rising"><path class="frame" d="M32 44h5v44h-5zM75 44h5v44h-5z"/><rect class="span" x="24" y="38" width="64" height="6"/></g>${WATER}${BANKS}`,
  Retractable: `${WATER}<rect class="span sliding" x="24" y="38" width="64" height="6"/>${BANKS}`,
  Pontoon: `${FROM_ABOVE}<g class="floating"><rect class="span" x="20" y="31" width="72" height="9"/><path class="light" opacity=".55" d="M32 27h8v17h-8zM52 27h8v17h-8zM72 27h8v17h-8z"/></g>`,
  Transporter: `${WATER}${BANKS}<path class="frame" d="M22 8h4v40h-4zM86 8h4v40h-4zM22 8h68v4H22z"/><g class="sliding"><path class="frame" d="M73 12h2v24h-2z"/><rect class="span" x="64" y="36" width="20" height="8"/></g>`,
  Submersible: `<rect class="span sinking" x="24" y="38" width="64" height="6"/>${WATER}${BANKS}`,
  Fan: `${WATER}${BANKS}${[1, 2, 3, 4].map(blade => `<rect class="span blade blade-${blade}" x="24" y="39" width="66" height="4"/>`).join('')}`,
  Tilt: `${WATER}${BANKS}<path class="arch" d="M24 44Q56-24 88 44"/><path class="deck" d="M24 44Q56 60 88 44"/>`,
  Rolling: `${WATER}${BANKS}<g class="rolling"><rect class="hoop" x="26" y="6" width="60" height="36" rx="5"/><rect class="span" x="24" y="38" width="64" height="6"/></g>`,
  Antique: `${WATER}<path class="land" d="M0 14h7V8h7v6h7V8h7v6h6v58H0zM84 44h28v28H84z"/><rect class="span leaf-gate" x="34" y="40" width="50" height="5"/>`,
};
const SAME_AS = { Curling: 'Bascule', Folding: 'Bascule' };
const STILL = `${WATER}${BANKS}<rect class="span" x="24" y="38" width="64" height="6"/>`;

export function diagram(type) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 112 72');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = DRAWINGS[SAME_AS[type] ?? type] ?? STILL;
  return svg;
}
