/* The yellow sign of the site as a badge. Its bridge opens further at every milestone, and at the last one a boat goes through. */
const OPEN = { 1: 7, 5: 15, 10: 24, 25: 34, 50: 46, 75: 62, 100: 80 };
const SAIL = '<g class="boat"><path d="M31.2 20.500v18h1.600v-18z"/><path d="M34 22.500c4 4 5.5 9 5.5 13.500H34zM30 26c-2.8 3-4.3 6.5-4.5 10H30z"/><path d="M23.5 38.500h17l-3 5h-11z"/></g>';

export function badge(percent) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'badge');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  const angle = OPEN[percent];
  svg.innerHTML = `<path class="sign" d="M32 2 62 32 32 62 2 32z"/><path d="M7.5 31.500H18v4.200h-.5v8H12v-8H7.500zM56.5 31.500H46v4.200h.5v8H52v-8h4.500z"/><circle cx="17" cy="33.6" r="2.1"/><circle cx="47" cy="33.6" r="2.1"/><path class="leaf" d="M17 31.500h14.600v4.200H17z" transform="rotate(${-angle} 17 33.6)"/><path class="leaf" d="M32.4 31.500H47v4.200H32.400z" transform="rotate(${angle} 47 33.6)"/>${percent === 100 ? SAIL : ''}<path class="wave" d="M20 48q3-3 6 0t6 0 6 0 6 0"/>`;
  return svg;
}

/** Opens the bridge on a badge from where the milestone before it stopped. */
export function openBadge(svg, percent) {
  const tiers = Object.keys(OPEN).map(Number);
  const from = OPEN[tiers[tiers.indexOf(percent) - 1]] ?? 0;
  const leaves = svg.querySelectorAll('.leaf');
  const boat = svg.querySelector('.boat');
  const start = performance.now() + 350;
  function draw(now) {
    const part = Math.min(1, Math.max(0, (now - start) / 1300));
    const angle = from + (OPEN[percent] - from) * (1 - (1 - part) ** 3);
    leaves[0].setAttribute('transform', `rotate(${-angle} 17 33.6)`);
    leaves[1].setAttribute('transform', `rotate(${angle} 47 33.6)`);
    boat?.setAttribute('opacity', Math.max(0, part * 2 - 1));
    if (part < 1 && svg.isConnected) requestAnimationFrame(draw);
  }
  draw(performance.now());
}
