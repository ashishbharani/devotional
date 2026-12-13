/* Lookup stays on the device. The edition index is requested only when submitted. */
export const key = text => String(text).normalize('NFC')
  .replace(/[\u200c\u200d]/gu, '').replace(/[^\p{L}\p{M}]+/gu,' ').trim();

const root = document.querySelector('#reader-first-line');
if (root) {
  const form = root.querySelector('[data-first-line-form]');
  const input = form.querySelector('input');
  const submit = form.querySelector('button');
  const status = root.querySelector('[data-first-line-status]');
  const results = root.querySelector('[data-first-line-results]');
  const source = new URL('../assets/reader-first-lines.json', import.meta.url);
  const reader = new URL('../reader/', import.meta.url);
  let index;
  form.hidden = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    results.replaceChildren();
    results.hidden = true;
    const query = key(input.value);
    if (query.split(' ').length < 2 || !/^[\p{Script=Devanagari}\p{M} ]+$/u.test(query)) {
      status.textContent = 'Enter at least two words in Devanagari.';
      return;
    }
    submit.disabled = true;
    status.textContent = 'Looking up verse openings…';
    try {
      if (!index) {
        const response = await fetch(source.href, {credentials:'same-origin'});
        if (!response.ok) throw Error('Index unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.openings)) throw Error('Index unavailable');
        index = data.openings.filter(row => Array.isArray(row) && row.length === 5 &&
          ['bhagavad-gita','hanuman-chalisa'].includes(row[0]) && typeof row[1] === 'string' &&
          row[1].startsWith(row[0] + '/') && /^(?:bhagavad-gita|hanuman-chalisa)\/chapter-[1-9]\d*\/(?:part-[1-9]\d*\/)?$/.test(row[1]) &&
          typeof row[2] === 'string' && /^[a-z0-9-]+$/.test(row[2]) && typeof row[3] === 'string' &&
          typeof row[4] === 'string').map(row => [...row, key(row[4])]);
      }
      const hits = index.filter(row => row[5] === query || row[5].startsWith(query + ' '));
      if (!hits.length) {
        status.textContent = 'No opening matches. Try the first two or three words in Devanagari.';
        return;
      }
      for (const [book, route, id, label, opening] of hits.slice(0,12)) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = new URL(`${route}#${id}`, reader);
        link.textContent = book === 'hanuman-chalisa' ? 'Hanuman Chalisa · ' + label : label;
        const original = document.createElement('p');
        original.lang = book === 'hanuman-chalisa' ? 'awa' : 'sa';
        original.textContent = opening;
        row.append(link, original);
        results.append(row);
      }
      results.hidden = false;
      status.textContent = hits.length > 12 ? `Showing 12 of ${hits.length} matches. Enter more words to narrow it down.`
        : `${hits.length} ${hits.length === 1 ? 'verse found' : 'verses found'}.`;
    } catch {
      status.textContent = 'Verse lookup could not load. Check your connection and try again, or browse Sacred Reader.';
    } finally {
      submit.disabled = false;
    }
  });
}
