import { badge, openBadge } from './badge.js';
import { bridges, isStanding, viewed } from './bridges.js';
import { el, number } from './dom.js';
import { TYPES } from './kinds.js';

/* Milestones for people who keep track of the bridges they have viewed. They count the whole map, not a filter. */
const STEPS = [1, 5, 10, 25, 50, 75, 100];
const PAPER = { 1: 70, 5: 100, 10: 130, 25: 170, 50: 230, 75: 310, 100: 460 }; // more confetti every time
const all = bridges.filter(isStanding);
export const steps = STEPS.map(percent => ({ percent, needed: Math.ceil((all.length * percent) / 100) }));
export const countViewed = () => all.filter(({ slug }) => viewed.has(slug)).length;

let note = null;

/** Celebrates when the bridge just viewed reached a milestone. */
export function cheer(before, after) {
  const step = steps.findLast(({ needed }) => before < needed && after >= needed);
  if (!step) return;
  const last = step.percent === 100;
  note?.remove();
  const sign = badge(step.percent);
  note = el(
    'div',
    { className: 'cheer', role: 'status' },
    sign,
    el('b', { textContent: `${step.percent}%` }),
    el('p', { textContent: last ? `You've viewed all ${number(all.length)} bridges.` : `You've viewed ${number(after)} bridges.` }),
  );
  const shown = note;
  document.body.append(shown);
  setTimeout(() => shown.remove(), last ? 12_000 : 7000);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  openBadge(sign, step.percent);
  confetti(PAPER[step.percent]);
}

/** Paper in the colors of the bridge types, thrown up from both lower corners. */
function confetti(count) {
  const canvas = el('canvas', { className: 'confetti', ariaHidden: 'true' });
  const sharp = Math.min(devicePixelRatio, 2);
  const [width, height] = [innerWidth, innerHeight];
  Object.assign(canvas, { width: width * sharp, height: height * sharp });
  document.body.append(canvas);
  const pen = canvas.getContext('2d');
  const colors = ['#ffcd00', ...Object.values(TYPES).map(([color]) => color)];
  const reach = Math.sqrt(2 * 900 * height); // what it takes to get to the top
  const bits = Array.from({ length: count }, (_, index) => {
    const left = index % 2 === 0;
    return {
      x: left ? 0 : width,
      y: height,
      right: (left ? 1 : -1) * Math.random() * Math.min(width * 0.55, 620),
      up: reach * (0.55 + Math.random() * 0.5),
      wait: Math.random() * 0.35,
      size: 6 + Math.random() * 6,
      turn: Math.random() * 7,
      spin: (Math.random() - 0.5) * 12,
      color: colors[index % colors.length],
    };
  });
  const start = performance.now();
  function draw(now) {
    const time = (now - start) / 1000;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    let flying = false;
    for (const bit of bits) {
      const age = time - bit.wait;
      if (age < 0) {
        flying = true;
        continue;
      }
      const y = bit.y - bit.up * age + 450 * age * age;
      if (y > height + 20) continue;
      flying = true;
      pen.save();
      pen.translate(bit.x + bit.right * age, y);
      pen.rotate(bit.turn + bit.spin * age);
      pen.scale(1, Math.cos(bit.turn + age * 9));
      pen.fillStyle = bit.color;
      pen.fillRect(-bit.size / 2, -bit.size / 3, bit.size, bit.size * 0.66);
      pen.restore();
    }
    if (flying && time < 8) requestAnimationFrame(draw);
    else canvas.remove();
  }
  requestAnimationFrame(draw);
}
