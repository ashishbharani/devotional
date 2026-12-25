/* Lookup stays on the device. The selected edition's index is requested only
   when submitted. No translation, phonetic guessing, or query persistence. */
export const key = text => String(text).normalize('NFC')
  .replace(/[\u200c\u200d]/gu, '').replace(/[^\p{L}\p{M}]+/gu,' ').trim();
export const regionalKey = text => String(text).normalize('NFC')
  .replace(/[^\p{L}\p{M}\u200c\u200d]+/gu, ' ').trim();

const scripts = {
  "sa-Latn": true, ta: [0x0B80, 0x0BFF], as: [0x0980, 0x09FF],
  ml: [0x0D00, 0x0D7F], mr: [0x0900, 0x097F], sa: [0x0900, 0x097F]
};
const sanskritReuse = {
  'kaivalya-upanishad': ['Public domain (historical Sanskrit text)', 'https://creativecommons.org/publicdomain/mark/1.0/', 'https://archive.org/download/wg206/WG206-1925-TheSaivaUpanishads_text.pdf'],
  'narayana-upanishad': ['CC0 1.0 Universal', 'https://creativecommons.org/publicdomain/zero/1.0/', 'https://ambuda.org/texts/narayanatharvashiraupanishat/'],
  'shvetashvatara-upanishad': ['CC0 1.0 Universal', 'https://creativecommons.org/publicdomain/zero/1.0/', 'https://archive.org/details/ishaetc108upanishadsnirnaysagar_202001'],
  'aitareya-upanishad': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://sa.wikisource.org/wiki/Special:PermanentLink/230282'],
  'isha-upanishad': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://sa.wikisource.org/wiki/Special:PermanentLink/37761'],
  'kena-upanishad': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://sa.wikisource.org/wiki/Special:PermanentLink/407400'],
  'mundaka-upanishad': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://sa.wikisource.org/wiki/Special:PermanentLink/415828'],
  'katha-upanishad': ['CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 'https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_kathopaniSad.xml'],
  'prashna-upanishad': ['CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 'https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_praznopaniSad-comm.xml'],
  'taittiriya-upanishad': ['CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 'https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_taittirIyopaniSad-zaMkarabhASya.xml']
};
function inScript(text, lang) {
  if (lang === "sa-Latn") return /^[A-Za-zāīūṛṝḷḹṅñṭḍṇśṣṃḥṁĀĪŪṚṜḶḸṄÑṬḌṆŚṢṂḤṀ]+(?: [A-Za-zāīūṛṝḷḹṅñṭḍṇśṣṃḥṁĀĪŪṚṜḶḸṄÑṬḌṆŚṢṂḤṀ]+)+$/u.test(text);
  const limits = scripts[lang];
  return !!limits && text.split(' ').length >= 2 && [...text].every(c =>
    c === ' ' || c === '\u200c' || c === '\u200d' ||
    (c.codePointAt(0) >= limits[0] && c.codePointAt(0) <= limits[1]));
}
function rowMatches(row, books) {
  return Array.isArray(row) && row.length === 5 && books.includes(row[0]) &&
    typeof row[1] === 'string' && row[1].startsWith(row[0] + '/') &&
    /^[a-z0-9-]+\/chapter-[1-9]\d*\/(?:part-[1-9]\d*\/)?$/.test(row[1]) &&
    typeof row[2] === 'string' && /^[a-z0-9-]+$/.test(row[2]) &&
    typeof row[3] === 'string' && typeof row[4] === 'string';
}
const reader = new URL('../reader/', import.meta.url);
const assets = new URL('../', import.meta.url);
const indexes = new Map();
let current, leave = () => {};

function init() {
  const root = document.querySelector('#reader-first-line');
  if (root === current) return;
  leave();
  current = root;
  if (!root) return;
  const form = root.querySelector('[data-first-line-form]');
  const input = form.querySelector('input'), select = form.querySelector('[data-first-line-book]');
  const submit = form.querySelector('button'), hint = form.querySelector('[data-first-line-script]');
  const status = root.querySelector('[data-first-line-status]');
  const results = root.querySelector('[data-first-line-results]'), credit = root.querySelector('[data-first-line-credit]');
  const events = new AbortController();
  const on = (element, event, fn) => element.addEventListener(event, fn, { signal:events.signal });
  let request, sequence = 0;
  function clear() {
    sequence++;
    request?.abort();
    request = null;
    submit.disabled = false;
    results.replaceChildren();
    results.hidden = true;
    status.textContent = '';
    credit?.replaceChildren();
    if (credit) credit.hidden = true;
  }
  function scope() {
    const option = select?.selectedOptions[0];
    if (!option || option.value === 'classic') return {classic:true, source:new URL('assets/reader-first-lines.json', assets)};
    const {book,lang,language,range,indexed,total,integrity,title} = option.dataset;
    if (!scripts[lang] || !/^[a-z0-9-]+$/.test(book) || !/^\d+$/.test(range) ||
        !/^[a-zA-Z0-9/+]{43}=$/.test(integrity?.slice(7) || '') || !integrity.startsWith('sha256-') ||
        !/^assets\/reader-openings\/[a-z0-9-]+-\d+-[a-f0-9]{64}\.json$/.test(option.value) ||
        !option.value.startsWith('assets/reader-openings/'+book+'-'+range+'-'))
      throw Error('Index unavailable');
    return {book,lang,language,range:Number(range),indexed:Number(indexed),total:Number(total),
      integrity,title,source:new URL(option.value,assets)};
  }
  function updateHint() {
    if (!hint) return;
    try {
      const selected = scope();
      hint.textContent = selected.classic ? 'Enter at least two words in Devanagari.' :
        `Enter at least two original ${selected.language} words. ${selected.indexed} of ${selected.total} reading-unit openings are searchable in this selection.`;
    } catch (_) { hint.textContent = 'This edition lookup is unavailable. Browse Sacred Reader below.'; }
  }
  function validate(data, s) {
    if (s.classic) {
      if (data.schema !== 1 || !Array.isArray(data.openings)) throw Error('Index unavailable');
      return {rows:data.openings.filter(row => rowMatches(row, ['bhagavad-gita','hanuman-chalisa'])).map(row => [...row,key(row[4])])};
    }
    if (data.schema !== 2 || data.book !== s.book || data.language !== s.lang || data.range !== s.range ||
        data.total !== s.total || !Array.isArray(data.openings) || data.openings.length !== s.indexed)
      throw Error('Index unavailable');
    const edition = data.edition;
    const sourceSanskrit = s.lang === 'sa' || s.lang === 'sa-Latn';
    const terms = sourceSanskrit ? sanskritReuse[s.book] : null;
    const reuse = edition && (sourceSanskrit ? terms && terms.every((value, i) => value === [edition.license,edition.licenseUrl,edition.sourceUrl][i]) :
      edition.license === 'CC BY-SA 4.0' && edition.licenseUrl === 'https://creativecommons.org/licenses/by-sa/4.0/' &&
      /^https:\/\/(?:ta|mr|as|ml)\.wikisource\.org\/.+/.test(edition.sourceUrl));
    if (!edition || typeof edition.credit !== 'string' || !reuse ||
        !/^[a-f0-9]{64}$/.test(edition.sourceSha256) || !/^[a-f0-9]{64}$/.test(edition.sha256))
      throw Error('Edition attribution unavailable');
    const seen = new Set();
    const rows = data.openings.map(row => {
      if (!rowMatches(row,[s.book]) || seen.has(row[2]) ||
          (s.range && !row[1].startsWith(s.book+'/chapter-'+s.range+'/'))) throw Error('Index unavailable');
      seen.add(row[2]);
      const normalized = regionalKey(row[4]);
      if (!inScript(normalized,s.lang)) throw Error('Index unavailable');
      return [...row,normalized];
    });
    return {rows,edition};
  }
  form.hidden = false;
  updateHint();
  if (select) on(select,'change',()=>{clear();updateHint();});
  on(input,'input',clear);
  on(form,'submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    clear();
    const generation = sequence;
    let s;
    try { s = scope(); }
    catch (_) { status.textContent = 'Verse lookup could not load. Browse Sacred Reader below.'; return; }
    const query = (s.classic ? key : regionalKey)(input.value);
    if (s.classic ? query.split(' ').length < 2 || !/^[\p{Script=Devanagari}\p{M} ]+$/u.test(query) : !inScript(query,s.lang)) {
      status.textContent = s.classic ? 'Enter at least two words in Devanagari.' :
        `Enter at least two original words in ${s.language} script.`;
      return;
    }
    request = new AbortController();
    submit.disabled = true;
    status.textContent = 'Looking up verse openings…';
    try {
      let index = indexes.get(s.source.href);
      if (!index) {
        const response = await fetch(s.source.href, {credentials:'same-origin',signal:request.signal,
          ...(s.integrity ? {integrity:s.integrity} : {})});
        if (!response.ok) throw Error('Index unavailable');
        index = validate(await response.json(), s);
        if (generation !== sequence || !root.isConnected) return;
        // Keep only the last used shard in memory so selecting a different
        // language does not accumulate a copy of the full source corpus.
        indexes.clear();
        indexes.set(s.source.href,index);
      }
      if (generation !== sequence || !root.isConnected) return;
      if (index.edition && credit) {
        const e=index.edition, source=document.createElement('a'), license=document.createElement('a');
        source.href=e.sourceUrl;source.textContent=e.credit;license.href=e.licenseUrl;license.textContent=e.license;
        const sourceRow=document.createElement('span'),licenseRow=document.createElement('span');
        sourceRow.className=licenseRow.className='hdc-opening-credit-row';
        sourceRow.append(source);licenseRow.append(license);
        credit.append('Opening-line source:',sourceRow,'Reuse terms:',licenseRow,
          'Full source and reuse details in the linked Reader edition.');
        credit.hidden=false;
      }
      const hits = index.rows.filter(row => row[5] === query || row[5].startsWith(query + ' '));
      if (!hits.length) {
        status.textContent = s.classic ? 'No opening matches. Try the first two or three words in Devanagari.' :
          `No opening matches in this selection. Try the original first two or three ${s.language} words, another range, or browse the complete edition.`;
        return;
      }
      for (const [book,route,id,label,opening] of hits.slice(0,12)) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = new URL(`${route}#${id}`,reader);
        link.textContent = s.classic ? book === 'hanuman-chalisa' ? 'Hanuman Chalisa · '+label : label
          : s.title+' · '+label;
        const original = document.createElement('p');
        original.lang = s.classic ? book === 'hanuman-chalisa' ? 'awa' : 'sa' : s.lang;
        original.textContent = opening;
        row.append(link,original);
        results.append(row);
      }
      results.hidden = false;
      status.textContent = hits.length > 12 ? `Showing 12 of ${hits.length} matches. Enter more words to narrow it down.` :
        s.classic ? `${hits.length} ${hits.length === 1 ? 'verse found' : 'verses found'}.` :
        `${hits.length} reading-unit opening${hits.length === 1 ? '' : 's'} found.`;
    } catch (_) {
      if (generation === sequence && root.isConnected)
        status.textContent = 'Verse lookup could not load. Check your connection and try again, or browse Sacred Reader.';
    } finally {
      if (generation === sequence && root.isConnected) { request = null; submit.disabled = false; }
    }
  });
  leave = () => {clear();events.abort();};
}
if (window.document$?.subscribe) window.document$.subscribe(init);
else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
else init();
