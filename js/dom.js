/** Creates an element, sets its properties and appends its children (null and false children are skipped). */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(child => child != null && child !== false));
  return node;
}

/** One of the icons in img/icons.svg. */
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `img/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

/** Browser storage, for small conveniences. Private windows may refuse it. */
export const memory = {
  get(key) {
    try {
      return localStorage.getItem(`drawbridges-${key}`);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(`drawbridges-${key}`, value);
    } catch {
      /* Nothing is lost but the convenience. */
    }
  },
};

export const byId = id => document.getElementById(id);

export const newTab = (href, ...children) =>
  el('a', { href, target: '_blank', rel: 'noopener' }, ...children);

export const number = value => value.toLocaleString('en-US');

/** Lower case without accents, so "Goteborg" finds "Göteborg". */
export const fold = text =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const press = (button, on) => button.setAttribute('aria-pressed', on);

export function toggle(set, value) {
  if (!set.delete(value)) set.add(value);
}

export function debounce(run, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(run, delay, ...args);
  };
}
