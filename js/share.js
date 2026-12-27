/** Shares a page with the menu of the phone. On a computer it copies the link. */
export async function share(title, path, label) {
  const url = new URL(path, document.baseURI).href;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      return await navigator.share({ title, url });
    } catch ({ name }) {
      if (name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    label.textContent = 'Link copied';
    setTimeout(() => (label.textContent = ''), 2000);
  } catch {
    prompt('Copy this link', url);
  }
}
