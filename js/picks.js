import { el } from './dom.js';

/* The other bridges behind "Show others". The first three are in index.html. Every photo here was looked at. */
const COMMONS = 'https://thumb.wikimedia.org/wikipedia/commons/thumb';
const MORE = [
  [
    {
      slug: 'wells-street-bridge-chicago',
      name: 'Wells Street Bridge',
      line: 'Elevated trains cross on its upper deck. Chicago',
      photo: 'c/c7/Wells_Street_Bridge_070512.jpg',
      credit: 'JeremyA, CC BY-SA 2.5',
    },
    {
      slug: 'aerial-lift-bridge-duluth',
      name: 'Aerial Lift Bridge',
      line: 'Rises to give ships 141 ft of room. Duluth, Minnesota',
      photo: '9/97/Aerial_lift_bridge_duluth_mn.jpg',
      credit: 'Matthew Field, CC BY-SA 4.0',
    },
    {
      slug: 'puente-de-la-mujer',
      name: 'Puente de la Mujer',
      line: 'Turns out of the way in under two minutes. Buenos Aires',
      photo: 'f/fe/Puente_de_la_Mujer_%282955817394%29.jpg',
      credit: 'Felipe Gabaldón, CC BY 2.0',
    },
  ],
  [
    {
      slug: 'moy-swing-bridge',
      name: 'Moy Swing Bridge',
      line: 'The keeper opens one half, then takes a boat to the other. Scotland',
      photo: '2/25/Moy_Swing_Bridge_-_geograph.org.uk_-_5388101.jpg',
      credit: 'Chris Heaton, CC BY-SA 2.0',
    },
    {
      slug: 'tower-bridge',
      name: 'Tower Bridge',
      line: 'Lifts more than 500 times a year. London',
      photo: '8/80/Tower_Bridge_-_geograph.org.uk_-_7978069.jpg',
      credit: 'Philip Halling, CC BY-SA 2.0',
    },
    {
      slug: 'damiatebrug',
      name: 'Damiatebrug',
      line: 'Dates from 1857 and still opens. Dordrecht, Netherlands',
      photo: '6/67/Drawbridge_Damiatebrug%2C_Dordrecht_%2813779968794%29.jpg',
      credit: 'Paul van de Velde, CC BY 2.0',
    },
  ],
];

const pickLink = ({ slug, name, line, photo, credit }, position) =>
  el(
    'a',
    { href: `#${slug}` },
    el('img', {
      src: `${COMMONS}/${photo}/${position ? 250 : 500}px-${photo.split('/').pop()}`,
      alt: `Photo of ${name}`,
      title: `Photo by ${credit}, Wikimedia Commons`,
      decoding: 'async',
    }),
    el('span', {}, el('b', { textContent: name }), el('small', { textContent: line })),
  );

let sets;
let shown = 0;

export function showOthers(box) {
  sets ??= [[...box.children], ...MORE.map(set => set.map(pickLink))];
  shown = (shown + 1) % sets.length;
  box.replaceChildren(...sets[shown]);
}
