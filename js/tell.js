import { el, icon } from './dom.js';
import { accountEmail } from './saved.js';

/* The comment and report form. It sends an email. */
const ADDRESS = 'kevin@kevinkrzynowek.com';

let bridge = null;

const title = el('h2');
const words = el('textarea', { name: 'words', rows: 6, required: true, maxLength: 4000 });
const email = el('input', { type: 'email', name: 'email', autocomplete: 'email' });
const name = el('input', { name: 'name', autocomplete: 'name', maxLength: 60 });
const nameLine = el('label', {}, 'Name to show with it', name);
const post = el('input', { type: 'checkbox', name: 'post', onchange: () => (nameLine.hidden = !post.checked) });
const postLine = el('label', { className: 'check' }, post, "OK to post this on the bridge's page");
/* People never see this box. Programs that fill in every form do. */
const trap = el('input', { name: 'more', tabIndex: -1, autocomplete: 'off' });
const send = el('button', { className: 'main', textContent: 'Send' });
const say = el('p', { className: 'say' });
say.setAttribute('role', 'status');
const close = el('button', { type: 'button', title: 'Close', onclick: () => note.close() }, icon('close'));
close.setAttribute('aria-label', 'Close');

const form = el(
  'form',
  { onsubmit: submit },
  el('label', {}, 'Message', words),
  postLine,
  nameLine,
  el('label', {}, 'Your email, if you want an answer', email),
  el('div', { className: 'trap', ariaHidden: 'true' }, trap),
  send,
);
const note = el('dialog', { id: 'note' }, el('header', {}, title, close), form, say);
note.addEventListener('click', event => {
  if (event.target === note) note.close();
});
document.body.append(note);

async function submit(event) {
  event.preventDefault();
  send.disabled = true;
  say.textContent = '';
  try {
    const response = await fetch('/api/bridge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        words: words.value,
        email: email.value,
        more: trap.value,
        post: Boolean(bridge) && post.checked,
        name: bridge && post.checked ? name.value : '',
        bridge: bridge?.name,
        slug: bridge?.slug,
      }),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(answer.error);
    form.hidden = true;
    words.value = '';
    say.textContent = 'Sent. Thank you.';
  } catch ({ message }) {
    const subject = encodeURIComponent(bridge ? bridge.name : 'Drawbridges of the World');
    say.replaceChildren(
      `${message || 'That did not go through.'} You can also write to `,
      el('a', { href: `mailto:${ADDRESS}?subject=${subject}`, textContent: ADDRESS }),
      '.',
    );
  }
  send.disabled = false;
}

export function openNote(about) {
  bridge = about ?? null;
  title.textContent = bridge ? bridge.name : 'Report a missing drawbridge';
  form.hidden = false;
  postLine.hidden = !bridge;
  nameLine.hidden = !bridge || !post.checked;
  email.value ||= accountEmail();
  say.textContent = '';
  note.showModal();
  words.focus();
}
