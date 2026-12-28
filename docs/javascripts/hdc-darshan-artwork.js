/* Optional alternate Darshan artwork. Keep the original Ganesha shrine and
   its calibrated lamps/bells intact; do not put those overlays on other art. */
(() => {
  'use strict';
  const opener = document.getElementById('darshan-artwork');
  if (!opener || typeof HTMLDialogElement === 'undefined' ||
      typeof HTMLDialogElement.prototype.showModal !== 'function') return;
  opener.setAttribute('aria-haspopup', 'dialog');
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const asset = /^assets\/images\/(?:deities|deity-gallery)\/[a-z0-9-]+-(?:640|1254)\.webp$/;
  const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  let data, modal, deity, expand, version, versionRow, stage, status, works, credits, close, request;
  let selected = null;
  function valid(payload) {
    if (!payload || !Array.isArray(payload.groups) || payload.groups.length !== 3) return false;
    const ids = new Set();
    return payload.groups.every(group => typeof group.label === 'string' &&
      Array.isArray(group.items) && group.items.every(row => {
        if (!row || !slug.test(row.id) || ids.has(row.id) || typeof row.title !== 'string' ||
            row.prayers !== 'categories/01-deities-sub-deities-and-divine-forms/' + row.id + '/' ||
            !/^tools\/art-gallery\/[a-z0-9-]+\/$/.test(row.gallery) ||
            !Array.isArray(row.variants) || row.variants.length < 1 || row.variants.length > 3 ||
            !row.variants.every(v => typeof v.label === 'string' && typeof v.kind === 'string' &&
              asset.test(v.src) && asset.test(v.small) && v.src.endsWith('-1254.webp') &&
              v.small === v.src.replace('-1254.webp', '-640.webp'))) return false;
        ids.add(row.id); return true;
      }));
  }
  function build() {
    modal = element('dialog');
    modal.id = 'darshan-artwork-dialog';
    modal.setAttribute('aria-labelledby', 'darshan-artwork-title');
    const header = element('header');
    const title = element('h2', 'Choose deity');
    title.id = 'darshan-artwork-title';
    close = element('button', 'Return to Ganesha');
    close.type = 'button'; close.className = 'action';
    close.addEventListener('click', () => modal.close());
    header.append(title, close);
    const label = element('label', 'Deity');
    deity = element('select'); deity.id = 'darshan-deity'; deity.disabled = true;
    label.htmlFor = deity.id;
    const expandLabel = element('label', 'Show all deities and forms');
    expandLabel.className = 'darshan-expand';
    expand = element('input'); expand.id = 'darshan-show-all'; expand.type = 'checkbox'; expand.disabled = true;
    expandLabel.htmlFor = expand.id; expandLabel.prepend(expand);
    versionRow = element('div'); versionRow.hidden = true;
    const vlabel = element('label', 'Artwork version');
    version = element('select'); version.id = 'darshan-art-version'; vlabel.htmlFor = version.id;
    versionRow.append(vlabel, version);
    status = element('p'); status.setAttribute('role', 'status');
    stage = element('figure'); stage.hidden = true;
    const links = element('nav'); links.setAttribute('aria-label', 'Selected artwork');
    works = element('a', 'Devotional works'); works.hidden = true;
    credits = element('a', 'Art details'); credits.hidden = true;
    const gallery = element('a', 'Open Art Gallery'); gallery.href = './tools/art-gallery/';
    links.append(works, credits, gallery);
    modal.append(header, label, deity, expandLabel, versionRow, status, stage, links);
    document.body.append(modal);
    deity.addEventListener('change', choose);
    expand.addEventListener('change', () => populate(true));
    version.addEventListener('change', showArtwork);
    modal.addEventListener('close', () => {
      stage.replaceChildren(); stage.hidden = true;
      deity.value = ''; expand.checked = false; selected = null; works.hidden = credits.hidden = true;
      versionRow.hidden = true; opener.focus();
    });
  }
  function populate(keepSelection = false) {
    const previous = keepSelection ? deity.value : '';
    const placeholder = element('option', 'Choose a deity');
    placeholder.value = '';
    deity.replaceChildren(placeholder);
    for (const group of (expand.checked ? data.groups : data.groups.slice(0, 2))) {
      const choices = element('optgroup'); choices.label = group.label;
      for (const row of group.items) {
        const option = element('option', row.title); option.value = row.id;
        choices.append(option);
      }
      deity.append(choices);
    }
    deity.disabled = expand.disabled = false;
    deity.value = previous;
    if (previous && deity.value !== previous) { deity.value = ''; choose(); }
    else if (!selected) status.textContent = 'Select an artwork for darshan.';
  }
  function choose() {
    selected = data.groups.flatMap(group => group.items).find(row => row.id === deity.value);
    stage.replaceChildren(); stage.hidden = true;
    works.hidden = credits.hidden = !selected; versionRow.hidden = !selected || selected.variants.length === 1;
    if (!selected) { status.textContent = 'Select an artwork for darshan.'; return; }
    version.replaceChildren(...selected.variants.map((v, i) => {
      const option = element('option', v.kind); option.value = String(i); return option;
    }));
    works.href = './' + selected.prayers; credits.href = './' + selected.gallery;
    showArtwork();
  }
  function showArtwork() {
    if (!selected) return;
    const v = selected.variants[Number(version.value)];
    if (!v) return;
    const img = element('img');
    img.alt = 'Devotional illustration of ' + v.label;
    img.width = 1254; img.height = 1254; img.decoding = 'async';
    img.sizes = '(max-width: 650px) 90vw, 650px';
    status.textContent = 'Loading ' + selected.title + '…';
    // New element for each selection: stale requests cannot overwrite a new image.
    img.addEventListener('load', () => {
      if (stage.firstElementChild === img) status.textContent = '';
    });
    img.addEventListener('error', () => {
      if (stage.firstElementChild === img) { stage.hidden = true; status.textContent = 'Artwork unavailable. Try another version or open the Gallery.'; }
    });
    stage.replaceChildren(img); stage.hidden = false;
    img.srcset = './' + v.small + ' 640w, ./' + v.src + ' 1254w';
    img.src = './' + v.src;
  }
  opener.addEventListener('click', async event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!modal) build();
    if (modal.open) return;
    modal.showModal(); close.focus();
    if (data) { populate(); return; }
    deity.disabled = true; status.textContent = 'Loading devotional artworks…';
    try {
      if (!request) request = fetch('./assets/darshan-artworks.json', {credentials: 'omit'})
        .then(r => { if (!r.ok) throw Error('Art inventory unavailable'); return r.json(); })
        .then(payload => { if (!valid(payload)) throw Error('Invalid art inventory'); return payload; });
      data = await request;
      if (modal.open) populate();
    } catch {
      request = null;
      if (modal.open) status.textContent = 'Artwork choices unavailable. Open the Gallery or close and try again.';
    }
  });
})();
