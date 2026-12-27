import { el } from './dom.js';

/* A short explanation next to a button, for a mouse that rests on it or a keyboard that reaches it.
   `drawing` makes a moving picture to go with it. */
const DELAY = 250;
const GAP = 8;
const box = el('div', { id: 'hint', popover: 'manual', role: 'tooltip' });
let timer;

const hide = () => {
  clearTimeout(timer);
  if (box.matches(':popover-open')) box.hidePopover();
};

function show(button, text, drawing) {
  if (!button.isConnected || !box.showPopover) return;
  if (!box.isConnected) document.body.append(box);
  box.replaceChildren(...(drawing ? [drawing()] : []), text);
  if (!box.matches(':popover-open')) box.showPopover();
  const { left, top, bottom } = button.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = box;
  const under = bottom + GAP + height < innerHeight;
  box.style.left = `${Math.max(GAP, Math.min(left, innerWidth - width - GAP))}px`;
  box.style.top = `${under ? bottom + GAP : top - GAP - height}px`;
}

export function hint(button, text, drawing) {
  button.setAttribute('aria-description', text);
  button.addEventListener('pointerenter', ({ pointerType }) => {
    if (pointerType !== 'mouse') return;
    clearTimeout(timer);
    timer = setTimeout(show, DELAY, button, text, drawing);
  });
  button.addEventListener('focus', () => button.matches(':focus-visible') && show(button, text, drawing));
  for (const end of ['pointerleave', 'blur', 'click']) button.addEventListener(end, hide);
}
addEventListener('scroll', hide, { capture: true, passive: true });
