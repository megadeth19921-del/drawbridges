import { byId, icon, memory } from './dom.js';

/* The side panel: drag its edge to resize it, or fold it away. On a phone it sits below the map. */
const SMALLEST = 260;
const FOLD_BELOW = 150;
const STEP = 24;

const app = byId('app');
const divider = byId('divider');
const button = byId('fold');
const phone = matchMedia('(max-width: 760px)');

const place = () => (phone.matches ? 'height' : 'width');
const largest = () => (phone.matches ? innerHeight * 0.85 : innerWidth * 0.6);

function resize(size) {
  if (size) {
    size = Math.round(Math.min(largest(), Math.max(phone.matches ? FOLD_BELOW : SMALLEST, size)));
    app.style.setProperty(`--side-${place()}`, `${size}px`);
  } else {
    app.style.removeProperty(`--side-${place()}`);
  }
  memory.set(place(), size || '');
}

export function foldSidebar(folded) {
  app.classList.toggle('folded', folded);
  const label = folded ? 'Show the side panel' : 'Hide the side panel';
  button.replaceChildren(icon(folded ? 'expand' : 'collapse'));
  button.title = label;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-expanded', !folded);
  memory.set('folded', folded ? 'yes' : '');
}

const sizeAt = ({ clientX, clientY }) => (phone.matches ? innerHeight - clientY : clientX);
const currentSize = () => byId('side').getBoundingClientRect()[place()];

divider.addEventListener('pointerdown', event => {
  divider.setPointerCapture(event.pointerId);
  divider.classList.add('dragging');
});
divider.addEventListener('pointermove', event => {
  if (divider.hasPointerCapture(event.pointerId)) resize(sizeAt(event));
});
divider.addEventListener('lostpointercapture', event => {
  divider.classList.remove('dragging');
  if (event.clientX + event.clientY > 0 && sizeAt(event) < FOLD_BELOW) {
    resize(null);
    foldSidebar(true);
  }
});
divider.addEventListener('dblclick', () => resize(null));
divider.addEventListener('keydown', event => {
  const change = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[event.key];
  if (!change) return;
  event.preventDefault();
  resize(currentSize() + change);
});
button.addEventListener('click', () => foldSidebar(!app.classList.contains('folded')));

for (const side of ['width', 'height']) {
  if (memory.get(side)) app.style.setProperty(`--side-${side}`, `${Number(memory.get(side))}px`);
}
foldSidebar(memory.get('folded') === 'yes');
