/* ABP Devotional theme — client helpers.
 * Exact titles use bounded shards. Broad, filtered and literal searches retain
 * the existing full search service. Both support Material instant navigation.
 */
(function () {
  "use strict";
  // Material owns navigation between pages. Remember its last destination
  // so an in-flight navigation away from Find can still be cancelled by Back.
  let themePath = location.pathname;
  window.location$?.subscribe?.(url => { themePath = url.pathname; });
  const findReturnKey = 'dhc:find-return';
  let returnPopURL;
  window.addEventListener('popstate', () => { returnPopURL = location.href; }, true);
  const YT = "https://www.youtube.com/results?search_query=";
  // smaller batches on phones keep the DOM light; "Show more" appends the next batch
  const BATCH = () => (window.matchMedia("(max-width: 37.5em)").matches ? 60 : 200);
  const t = (key) => (window.abpI18n ? window.abpI18n.t(key) : key);
  // Keep an English fallback for a reader whose older cached language
  // runtime does not yet understand these named message templates.
  const formatUi = (key, fallback, args = {}) => window.abpI18n?.formatMessage?.(key, args) ??
    fallback.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_, name) =>
      typeof args[name] === "number" ? args[name].toLocaleString("en") : String(args[name] ?? ""));
  function displayUi(node, key, fallback, args = {}) {
    if (window.abpI18n?.setMessageText) window.abpI18n.setMessageText(node, key, args);
    else node.textContent = formatUi(key, fallback, args);
  }

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const highlight = (title, query) => {
    const words = query.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
    if (!words.length) return esc(title);
    const pattern = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'giu');
    return title.split(pattern).map((part, i) => i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)).join('');
  };

  // The catalogue index is fetched and may be restored from an older cache.
  // Constrain destinations before they reach HTML, just as Favourites does.
  function catalogueHref(value, base) {
    const fallback = new URL("find/", base).href;
    try {
      const url = new URL(value, base);
      if (url.origin !== base.origin || url.protocol !== base.protocol ||
          url.username || url.password || url.search || !url.pathname.startsWith(base.pathname)) return fallback;
      const path = url.pathname.slice(base.pathname.length);
      // Published catalogue directories, their legacy index.html links and
      // numbered parts. No encoded path separators, sibling apps or redirects.
      if (!/^categories\/[a-z0-9-]+(?:\/[a-z0-9-]+(?:\/part-[1-9]\d*)?)?(?:\/(?:index\.html)?)?$/i.test(path)) return fallback;
      if (url.hash && !/^[a-z0-9_-]+$/i.test(decodeURIComponent(url.hash.slice(1)))) return fallback;
      return url.href;
    } catch (_) { return fallback; }
  }

  const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
  const videoId = /^[A-Za-z0-9_-]{11}$/;
  function listenHref(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
      const path = url.pathname.replace(/\/$/, "");
      // Short links, direct recordings and search/playlist/channel pages only.
      // In particular YouTube's redirect and attribution endpoints are not
      // recording links; a trusted hostname alone is not sufficient.
      if (url.hostname === "youtu.be") return videoId.test(path.slice(1)) ? url.href : null;
      if (!youtubeHosts.has(url.hostname)) return null;
      if (path === "/results" && url.searchParams.get("search_query")) return url.href;
      if (path === "/watch" && videoId.test(url.searchParams.get("v") || "")) return url.href;
      if (path === "/playlist" && /^[A-Za-z0-9_-]+$/.test(url.searchParams.get("list") || "")) return url.href;
      if (/^\/(?:shorts|live|embed|v)\/[A-Za-z0-9_-]{11}$/.test(path)) return url.href;
      if (/^\/(?:channel\/[A-Za-z0-9_-]+|c\/[A-Za-z0-9_.-]+|user\/[A-Za-z0-9_.-]+|@[A-Za-z0-9_.-]+)(?:\/(?:videos|playlists|streams|shorts|featured))?$/.test(path)) return url.href;
      return null;
    } catch (_) { return null; }
  }


  async function initFinder() {
    const root = document.querySelector(".abp-finder");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    const indexUrl = new URL(root.dataset.index, location.href);
    const siteRoot = new URL("../", indexUrl);
    const $ = (id) => root.querySelector("#" + id);
    const q = $("abp-q"), cat = $("abp-cat"), lang = $("abp-lang"), country = $("abp-country"), form = $("abp-form");
    const status = $("abp-status"), out = $("abp-results");
    const combine = $("abp-combine-listings");
    if (combine) $("abp-combine-listing-controls").hidden = false;
    const recentPanel = root.querySelector('[data-recent-finds]');
    if (recentPanel) import(new URL('javascripts/dhc-recent-finds.mjs', siteRoot))
      .then(module => { if (root.isConnected) module.initRecentFinds(root, siteRoot, out); })
      .catch(() => { /* Search remains usable when this optional feature cannot load. */ });

    const filterPanel = $("abp-advanced-filters"), filterCount = $("abp-active-filters");
    const initialParams = new URLSearchParams(location.search);
    let searchLocation = new URL(location.href);
    if (!q.value) q.value = initialParams.get('w') || '';
    selectValue(cat, initialParams.get('category') || '');
    let legacyTier = initialParams.get('tier') || '';

    const quick = JSON.parse(root.dataset.quickSearch);
    const workIdentity = JSON.parse(root.dataset.workIdentity || '{"sources":{}}');
    const reviewedByEntry = new Map(Object.values(workIdentity.reviewedGroups || {})
      .flatMap(group => Object.keys(group.sources).map(id => [id, group])));
    let data = quick, service, sequence = 0, identity = '', literal = false, committedURL = location.href, nodeLimit = 30;
    let forceFull = initialParams.get('full') === '1';
    let pendingReturn = null;
    const langOrder = data.langs.map((l, i) => [l, i]).sort((a, b) => a[0].localeCompare(b[0]));
    lang.insertAdjacentHTML("beforeend", langOrder.map(([l, i]) => `<option value="${i}">${esc(l || "—")}</option>`).join(""));
    const offeredForms = new Set();
    function addForms(forms) {
      for (const name of [...new Set(forms)].filter(Boolean).sort()) {
        if (offeredForms.has(name)) continue;
        offeredForms.add(name);
        const old = [...form.options].find(option => option.value === name && option.dataset.unavailable);
        if (old) { delete old.dataset.unavailable; delete old.dataset.requested; old.removeAttribute("lang"); old.textContent = name; }
        else form.add(new Option(name, name));
      }
    }
    addForms(data.forms);
    const exactSource = $("abp-exact-source"), fullButton = $("abp-full-search"), retry = $("abp-retry-full");
    const normalized = phrase => phrase.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
    const shards = new Map();
    let quickRows = null, quickMode = false;
    async function lookup(key) {
      let hash = 2166136261;
      for (const char of key) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
      const name = (hash & 255).toString(16).padStart(2, '0');
      if (!shards.has(name)) {
        // Bound stored shards to twelve; browsing many exact titles stays small.
        if (shards.size >= 12) shards.delete(shards.keys().next().value);
        shards.set(name, fetch(new URL('assets/exact-find/' + quick.revision + '/' + name + '.json', siteRoot),
          { signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(15000) : undefined }).then(response => {
          if (!response.ok) throw Error('Exact title index unavailable');
          return response.json();
        }).catch(error => { shards.delete(name); throw error; }));
      }
      const entries = await shards.get(name);
      return Object.hasOwn(entries, key) ? entries[key] : [];
    }
    function identify(phrase) {
      const cleaned = phrase.replace(/[?!]+$/, '').trim()
        .replace(/^(?:please\s+)?(?:(?:take|bring)\s+me\s+to|(?:show|find|give)(?:\s+me)?|open|read|(?:listen|hear)(?:\s+to)?)\s+/i, '');
      const match = cleaned.match(/\s+in\s+([a-z]+)$/i);
      const requested = match?.[1].toLowerCase() || '';
      const key = normalized(match ? cleaned.slice(0, -match[0].length) : cleaned);
      // These prefixes are accepted only for the two curated original-source
      // shortcuts; do not alter the catalogue query or infer an edition.
      const sourceKey = key.replace(/^the /, '');
      const hanuman = /^(?:(?:shri|sri|shree|śrī) )?hanum[aā]n ch[aā]l[iī]s[aā]$|^(?:श्री )?हनुमान चालीसा$/u.test(sourceKey);
      const gita = /^(?:bhagavad[ -]+)?g[iī]t[aā]$|^(?:भगवद्?\s*)?गीता$/u.test(sourceKey) && readerRoutes.has('bhagavad gita');
      if (hanuman && quick.works.length) return { kind: 'hanuman', key: 'hanuman chalisa', requested };
      if (gita) return { kind: 'gita', key: 'bhagavad gita', requested };
      return null;
    }
    function sourceCard(known, filtered = false) {
      if (!known) { exactSource.replaceChildren(); exactSource.hidden = true; return; }
      const isHanuman = known.kind === 'hanuman';
      const ref = isHanuman ? quick.works[0] : ['Bhagavad Gita', 'Sanskrit', readerRoutes.get('bhagavad gita')];
      const isRequestedOriginal = !known.requested || known.requested === ref[1].toLowerCase();
      const heading = document.createElement('h2');
      heading.textContent = filtered ? 'Original-language reference (separate from filters)' : 'Original-language reference';
      const text = document.createElement('p');
      text.textContent = ref[0] + ' · Original ' + ref[1] + '. ' +
        (isRequestedOriginal ? '' : 'No verified on-site ' + known.requested[0].toUpperCase() + known.requested.slice(1) +
          ' translation is offered by this shortcut. ') +
        (isHanuman ? 'Search recordings opens YouTube results, not a specific recording.' : 'The hosted Reader opens the original text.');
      const actions = document.createElement('p');
      const add = (label, path) => {
        const link = document.createElement('a');
        link.className = 'abp-reading-link';
        link.textContent = label;
        link.href = path;
        if (actions.childNodes.length) actions.append(' · ');
        actions.append(link);
      };
      add(isHanuman ? 'View exact catalogue reference' : 'Read original here', ref[2]);
      if (isHanuman) add('Search recordings on YouTube', ref[3]);
      else {
        if (workIdentity.gitaListen) add('Listen to Chapter 1 · Sanskrit recording', new URL(workIdentity.gitaListen, siteRoot).href);
        if (workIdentity.gitaSource) add('Source · Reader edition manifest', new URL(workIdentity.gitaSource, siteRoot).href);
      }
      exactSource.replaceChildren(heading, text, actions);
      exactSource.hidden = false;
    }

    const countryLabels = data.countries?.labels || {};
    const countryLabel = code => code === 'IN' ? t('countryIndia') : code === 'unverified' ? t('countryUnverified') : countryLabels[code] || code;
    function updateCountryLabels() {
      for (const option of country.options) if (option.value && !option.dataset.unavailable) option.textContent = countryLabel(option.value);
    }
    const codes = Object.keys(countryLabels).sort((a,b) => countryLabels[a].localeCompare(countryLabels[b]));
    if (data.countries?.hasUnverified) codes.push('unverified');
    for (const code of codes) country.append(new Option(countryLabel(code),code));
    const legacyNote = $("abp-legacy-tier-note");
    const more = $("abp-more"), recovery = $("abp-search-recovery"), clearFilters = $("abp-clear-filters");
    let hits = [], shown = 0;
    const readerRoutes = new Map(JSON.parse(root.dataset.readerRoutes || "[]").map(([title, path]) => [title.toLowerCase(), path]));

    function groupWorkHits(rawHits, works, known) {
      const results = [], sources = [];
      let position = -1;
      for (const hit of rawHits) {
        const id = works[hit.index][6];
        if (!Object.hasOwn(workIdentity.sources, id)) { results.push(hit); continue; }
        sources.push(id);
        // Keep the first hit's rank. Prefer the canonical row only when it
        // matched these filters, so narrower queries retain their provenance.
        if (position === -1) position = results.push(hit) - 1;
        else if (id === workIdentity.primary) results[position] = hit;
      }
      if (position !== -1) {
        results[position] = {...results[position], workSources: sources};
        if (known?.kind === 'hanuman' && (!known.requested || known.requested === 'awadhi')) sourceCard(null);
      }
      const reviewedHits = [], positionByGroup = new Map();
      for (const hit of results) {
        const id = works[hit.index][6], group = reviewedByEntry.get(id);
        if (!group) { reviewedHits.push(hit); continue; }
        const existing = positionByGroup.get(group);
        if (existing) existing.reviewed.ids.push(id);
        else {
          const row = {...hit, reviewed: {group, ids: [id]}};
          reviewedHits.push(row);
          positionByGroup.set(group, row);
        }
      }
      if (!combine?.checked) return reviewedHits;
      const byListing = new Map(), grouped = [];
      for (const hit of reviewedHits) {
        // Already-supported, independently sourced original-work cards keep
        // their own reviewed identity and behaviour.
        if (hit.workSources || hit.reviewed) { grouped.push(hit); continue; }
        const w = works[hit.index];
        const key = JSON.stringify([w[0], w[1], w[2], w[3], w[4],
          Array.isArray(w[7]) ? [...w[7]].sort() : null]);
        const previous = byListing.get(key);
        if (previous === undefined) {
          byListing.set(key, grouped.length);
          grouped.push({...hit, matchingListings: []});
        } else {
          grouped[previous].matchingListings.push(w);
        }
      }
      return grouped;
    }

    function row(w, i, {reason, titleSpellingRecovery, workSources, matchingListings, reviewed}) {
      const place = Array.isArray(w[5]) ? w[5] : data.places[w[5]];
      const rawHref = w[1] === 0 ? YT + encodeURIComponent(w[0]).replace(/%20/g, "+") : w[1];
      const href = listenHref(rawHref) ? rawHref : null;
      const [grp, form] = place[2].split(" › ");
      const locationHref = catalogueHref(place[0], siteRoot);
      const recentPath = recentPanel && locationHref !== new URL("find/", siteRoot).href ? new URL(locationHref) : null;
      if (recentPath) recentPath.hash = 'work-' + w[6];
      const recordAttrs = recentPath ? ` data-recent-id="${esc(w[6])}" data-recent-title="${esc(w[0])}" data-recent-path="${esc(recentPath.pathname+recentPath.hash)}"` : "";
      const recordOpen = recentPath ? ' data-recent-open' : '';

      const workCountries = Array.isArray(w[7]) ? w[7] : data.countries?.baseline ? [data.countries.baseline] : [];
      const countryText = (workCountries.length ? workCountries : ['unverified']).map(countryLabel).join(', ');
      const titleKey = w[0].toLowerCase();
      const readerPath = workSources ? (workIdentity.read && new URL(workIdentity.read, siteRoot).href)
        : titleKey === 'hanuman chalisa' ? '' : readerRoutes.get(titleKey);
      const readHere = readerPath ? `<br><a class="abp-reading-link"${recordOpen} href="${esc(readerPath)}" aria-label="Read ${esc(w[0])} here, original text">Read original here</a>` : "";
      const favourite = window.abpFavourites?.buttonHTML({
        id: w[6], title: w[0], category: place[3] || String(place[1]), group: grp,
        language: data.langs[w[2]], form: data.forms[w[3]], tier: w[4],
        location: place[0], youtube: href,
      }) || "";
      const title = `<span class="abp-work-title">${highlight(w[0], q.value)}</span>`;
      const listen = href ? `<a${recordOpen} href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(w[0])} — ${esc(t("searchYoutube"))}, ${esc(t("newTab"))}">` +
        `<span class="abp-play" aria-hidden="true"></span>${workSources ? 'Search recordings on YouTube' : title}</a>`
        : (workSources ? "" : title);
      const primarySource = workIdentity.sources[w[6]];
      const otherSources = workSources?.filter(id => id !== w[6]) || [];
      const moreSources = otherSources.length ? `<details><summary>Other source entries (${otherSources.length})</summary><ul>${otherSources.map(id => {
        const source = workIdentity.sources[id];
        return `<li><a href="${esc(catalogueHref(source.url, siteRoot))}">${esc(source.group)} · v15 p. ${esc(source.page)}</a></li>`;
      }).join('')}</ul></details>` : '';
      const verifiedRefs = reviewed ? `<details data-reviewed-work><summary>Reviewed catalogue references (${reviewed.ids.length})</summary>
        <p>These references name the same text. Their editions and recordings are not assumed identical.
        <a href="${esc(reviewed.group.authority)}">Consult an independent text source</a>.</p><ul>
        ${reviewed.ids.map(id => {
          const ref = reviewed.group.sources[id];
          return `<li><a href="${esc(catalogueHref(ref.url, siteRoot))}">${esc(ref.group)} · v15 p. ${esc(ref.page)}</a></li>`;
        }).join('')}</ul></details>` : '';
      const matching = matchingListings?.length ? `<details><summary>Matching catalogue listings (${matchingListings.length + 1})</summary><ul>${[w, ...matchingListings].map(entry => {
        const scope = Array.isArray(entry[5]) ? entry[5] : data.places[entry[5]];
        const link = new URL(catalogueHref(scope[0], siteRoot));
        if (link.href !== new URL("find/", siteRoot).href) link.hash = `work-${entry[6]}`;
        return `<li><a href="${esc(link.href)}">${esc(scope[2])} · ${esc(entry[6])}</a></li>`;
      }).join('')}</ul></details>` : '';
      return (
        `<tr role="row"${recordAttrs}${workSources ? ' data-work-result' : ''}><td role="cell" class="n">${i + 1}</td>` +
        `<th role="rowheader" scope="row" class="w">${workSources ? title + '<small>Original Awadhi</small>' : ''}${listen}${favourite}${readHere}<small class="abp-search-reason"${titleSpellingRecovery ? ' data-i18n="findPossibleTitle"' : ''}>${esc(reason)}</small></th>` +
        `<td role="cell" class="lang" data-label="${esc(t("language"))}" data-i18n-label="language">${esc(data.langs[w[2]] || "—")}</td>` +
        `<td role="cell" class="form" data-label="${esc(t("form"))}" data-i18n-label="form">${esc(data.forms[w[3]] || "—")}</td>` +
        `<td role="cell" class="tier" data-label="${esc(t("country"))}" data-i18n-label="country">${esc(countryText)}</td>` +
        `<td role="cell" class="where" data-label="${esc(t("foundIn"))}" data-i18n-label="foundIn"><a${recordOpen} href="${esc(catalogueHref(primarySource?.url || place[0], siteRoot))}">${workSources ? 'Source · ' : ''}${esc(grp)}<span class="abp-sr">, ${esc(form || "")}</span></a>` +
        `<small aria-hidden="true">${esc(place[1])}. ${esc(form || "")}</small>${moreSources}${verifiedRefs}${matching}</td></tr>`
      );
    }

    function renderMore() {
      const next = hits.slice(shown, shown + BATCH());
      out.insertAdjacentHTML("beforeend", next.map((hit, i) => row(quickRows ? quickRows[hit.index] : data.works[hit.index], shown + i, hit)).join(""));
      window.abpFavourites?.paintButtons(out);
      if (window.abpI18n) window.abpI18n.translate(out);
      // The existing transliterator intentionally replaces title text. Apply
      // literal highlighting afterwards without changing its original-text map.
      out.querySelectorAll('.abp-work-title').forEach(title => { title.innerHTML = highlight(title.textContent, q.value); });
      shown += next.length;
      more.hidden = shown >= hits.length;
      // A language change can supersede the initial results request. Restore
      // from whichever matching render actually displays results.
      if (pendingReturn && shown) {
        const entry = pendingReturn, revision = sequence;
        requestAnimationFrame(() => {
          if (pendingReturn === entry && revision === sequence && root.isConnected &&
              location.href === entry.href && q.value === entry.query) {
            pendingReturn = null;
            window.scrollTo({ top: entry.y, behavior: 'instant' });
          }
        });
      }
      if (hits.length) {
        const args = {total: hits.length, shown};
        if (quickMode) displayUi(status, hits.length === 1 ? "findExactOne" : "findExactMany",
          hits.length === 1 ? "{total} exact result · {shown} shown" : "{total} exact results · {shown} shown", args);
        else displayUi(status, "findResultCount", "{total} works · {shown} shown", args);
      }
      displayUi(more, "findMore", "Show more ({remaining})", {remaining: hits.length - shown});
    }

    function searchURL(name, id = '') {
      const url = new URL('find/', siteRoot);
      url.searchParams.set('w', name);
      if (id) url.searchParams.set('identity', id);
      return url.href;
    }
    function group(id, title, rows) {
      $(id).innerHTML = rows.length ? `<h2>${esc(title)}</h2><ul class="abp-search-grid">${rows.join('')}</ul>` : '';
    }
    function updateUnavailableLabel(option) {
      option.textContent = formatUi("findUnknownFilter", "Unavailable filter: {label}", {label: option.dataset.requested || option.value});
      option.lang = window.abpI18n?.messageLanguage?.("findUnknownFilter") || "en";
    }
    function selectValue(select, value, label = value) {
      let option = [...select.options].find(o => o.value === value);
      if (!option && value) {
        option = document.createElement('option'); option.value = value;
        option.dataset.unavailable = '1'; select.append(option);
      }
      if (option?.dataset.unavailable) { option.dataset.requested = label; updateUnavailableLabel(option); }
      select.value = value;
    }
    function restore() {
      const params = new URLSearchParams(location.search);
      q.value = params.get('w') || '';
      selectValue(cat, params.get('category') || '');
      const language = (params.get('language') || '').trim();
      const key = normalized(language);
      const languageValue = /^\d+$/.test(language) ? language : language ? String(data.langs.findIndex(label => normalized(label) === key)) : '';
      selectValue(lang, languageValue, language);
      legacyTier = params.get('tier') || '';
      const requestedCountry = params.get('country') || '';
      selectValue(country, requestedCountry.toLowerCase() === 'unverified' ? 'unverified' : requestedCountry.toUpperCase(), requestedCountry);
      selectValue(form, params.get('form') || '');
      identity = params.get('identity') || '';
      literal = params.get('literal') === '1';
      forceFull = params.get('full') === '1';
    }
    function setURL(historyMode, filters, previousScroll) {
      if (!historyMode) return;
      const url = new URL(location.href);
      const urlFilters = { ...filters,
        language: lang.value === '' ? '' : data.langs[Number(lang.value)] ?? lang.selectedOptions[0]?.dataset.requested ?? '',
        full: forceFull ? '1' : '' };
      for (const [key, value] of Object.entries({ w: q.value.trim(), ...urlFilters })) {
        value !== '' ? url.searchParams.set(key, value) : url.searchParams.delete(key);
      }
      if (historyMode === 'push' && url.href !== committedURL) {
        history.replaceState({ ...history.state, abpFindY: previousScroll }, '', committedURL);
        history.pushState(null, '', url);
        committedURL = url.href;
      } else if (url.href !== location.href) history.replaceState(history.state, '', url);
      searchLocation = new URL(location.href);
    }
    function clearResults() {
      out.replaceChildren();
      hits = [];
      quickRows = null;
      shown = 0;
      more.hidden = true;
      ['abp-search-identities', 'abp-search-hierarchy', 'abp-search-related', 'abp-suggestions']
        .forEach(id => $(id).replaceChildren());
    }
    function offerFilterRemoval() {
      if (!recovery) return;
      const choices = $('abp-recovery-filters');
      choices.replaceChildren();
      const append = (key, fallback, args, remove) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'abp-btn';
        displayUi(button, key, fallback, args);
        button.addEventListener('click', () => {
          clearTimeout(timer);
          remove();
          nodeLimit = 30;
          q.focus();
          run('push');
        });
        choices.append(button);
      };
      for (const [select, label] of [[cat, 'category'], [lang, 'language'], [country, 'country'], [form, 'form']]) {
        if (select.value) append("findRemoveFilter", "Remove {label}: {value}", {
          label: window.abpI18n?.language && window.abpI18n.language !== "en" ? t(label) : label,
          value: select.selectedOptions[0]?.textContent || select.value
        }, () => { select.value = ''; });
      }
      if (legacyTier) append("findRemoveOldTier", "Remove old tier filter", {}, () => { legacyTier = ''; });
      if (identity) append("findRemoveIdentity", "Remove identity filter", {}, () => { identity = ''; });
      clearFilters.hidden = !choices.childElementCount;
      recovery.hidden = false;
    }
    let explicitlyRequested = false, retryExact = false;
    async function run(historyMode = 'replace', explicit = false) {
      explicitlyRequested = explicit;
      if (filterCount) {
        const count = [cat.value, lang.value, country.value, form.value].filter(Boolean).length;
        filterCount.hidden = count === 0;
        filterCount.textContent = count ? `(${count})` : "";
      }
      const current = ++sequence;
      const previousScroll = window.scrollY;
      const filters = { category: cat.value, language: lang.value, tier: legacyTier, country: country.value, form: form.value, identity, literal: literal ? '1' : '' };
      const query = q.value.trim();
      fullButton.hidden = !query;
      const hasFilter = Object.values(filters).some(Boolean);
      const known = identify(query);
      sourceCard(known, hasFilter);
      if (legacyNote) legacyNote.hidden = !legacyTier;
      if (recovery) recovery.hidden = true;
      retry.hidden = true; retryExact = false;
      if (!query && !hasFilter && !forceFull) {
        clearResults();
        displayUi(status, "findReady", "{total} works · Enter a title or choose a filter.", {total: quick.total});
        setURL(historyMode, filters, previousScroll);
        return;
      }
      if (!hasFilter && !forceFull && (known || !service)) {
        clearResults();
        if (known) displayUi(status, "findOriginalLookup", "Original reference available. Looking up exact entries…");
        else displayUi(status, "findExactLookup", "Looking up exact catalogue titles…");
        let exact = [], quickUnavailable = false;
        try {
          const key = known?.key || normalized(query);
          if (key.length <= 250) exact = await lookup(key);
        } catch { quickUnavailable = true; }
        if (current !== sequence || !root.isConnected) return;
        if (quickUnavailable && (known || !explicit)) {
          if (navigator.onLine) displayUi(status, "findExactUnavailable", "Exact-title lookup is unavailable. Retry it or choose Search full catalogue.");
          else displayUi(status, "findExactOffline", "You’re offline and this exact-title index is unavailable. Reconnect and retry. Your search is still here.");
          retryExact = true;
          displayUi(retry, "findRetryExact", "Retry exact-title lookup");
          retry.hidden = false;
          setURL(historyMode, filters, previousScroll);
          return;
        }
        if (exact.length || known) {
          quickMode = true;
          if (known?.kind === 'hanuman') {
            const preferred = key => key[5][2].toLowerCase() === 'hanuman › chalisa' ? 0 : 1;
            exact = [...exact].sort((a, b) => preferred(a) - preferred(b));
          }
          // An inferred language request cannot turn the primary work into a
          // translation. Display only applicable exact rows; keep the source.
          if (known?.requested) exact = exact.filter(work =>
            (quick.langs[work[2]] || '').toLowerCase() === known.requested);
          quickRows = exact;
          hits = groupWorkHits(exact.map((_, index) => ({ index, reason: 'Exact catalogue title' })), exact, known);
          if (hits.length) renderMore();
          else displayUi(status, "findOriginalOther", "See the original reference above. Search the full catalogue for other editions and variants.");
          setURL(historyMode, filters, previousScroll);
          return;
        }
        if (!explicit) {
          displayUi(status, "findNoExact", "No exact title found. Press Search for related works and other spellings.");
          setURL(historyMode, filters, previousScroll);
          return;
        }
      }
      quickMode = false;
      clearResults();
      displayUi(status, "loading", "Loading…");
      let result;
      try {
        const active = service || await window.abpSearch.load();
        if (!service) {
          service = active;
          data = service.compact;
          addForms(service.index.forms.map(f => f.name));
        }
        if (current !== sequence || !root.isConnected) return;
        result = await service.search(query, { ...filters, nodeLimit });
      } catch {
        if (current === sequence && root.isConnected) {
          if (navigator.onLine) displayUi(status, "errorIndex", "Could not load the works index.");
          else displayUi(status, "findFullOffline", "You’re offline. Reconnect and retry. Your search is still here.");
          setURL(historyMode, filters, previousScroll);
          displayUi(retry, "findRetry", "Retry search");
          retry.hidden = false;
        }
        return;
      }
      if (current !== sequence || !root.isConnected) return;
      out.replaceChildren();
      quickRows = null;
      hits = groupWorkHits(result.hits, data.works, known);
      shown = 0;
      group('abp-search-identities', 'Deities and Divine Identities', result.identities.map(e =>
        `<li><a href="${esc(searchURL(e.name, e.id))}">${esc(e.name)}</a><small>Matched name: ${esc(e.matched)}${e.corrected ? ' (likely spelling correction)' : ''}</small><small>${esc(e.context)}${e.ambiguous ? ' · Choose an identity to disambiguate' : ''}</small></li>`));
      group('abp-search-hierarchy', 'Categories, Sections and Subsections', result.nodes.map(n =>
        `<li><a href="${esc(catalogueHref(n.url, siteRoot))}">${esc(n.name)}</a><small>${esc(n.kind)} · Category ${esc(n.category)}</small></li>`));
      if (result.nodeCount > result.nodes.length) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'abp-btn';
        displayUi(button, "findSectionsMore", "Show more sections ({remaining})", {remaining: result.nodeCount - result.nodes.length});
        button.addEventListener('click', () => { nodeLimit += 30; run(false); });
        $('abp-search-hierarchy').append(button);
      }
      const related = result.identities.flatMap(e => [...e.parents, ...e.children].map(r => ({ ...r, from: e.name })));
      const relatedIds = new Set();
      group('abp-search-related', 'Related Forms and Traditions', related.filter(r => !relatedIds.has(r.id) && relatedIds.add(r.id)).map(r => {
        const entity = service.index.entities.find(e => e.id === r.id);
        const edgeFrom = service.index.entities.find(e => e.id === r.edgeFrom)?.name || r.from;
        const edgeTo = service.index.entities.find(e => e.id === r.edgeTo)?.name || entity.name;
        const relationship = r.depth > 1 ? `Connected through ${r.depth} documented steps · ${r.from}` : `${edgeFrom} — ${r.type.replaceAll('_', ' ')} — ${edgeTo}`;
        return `<li><a href="${esc(searchURL(entity.name, entity.id))}">${esc(entity.name)}</a><small>${esc(relationship)}</small></li>`;
      }));
      $('abp-suggestions').innerHTML = result.suggestions.map((s, i) => `<button type="button" data-suggestion="${i}">${esc(s.label)}</button>`).join('');
      $('abp-suggestions').querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
        const suggestion = result.suggestions[Number(button.dataset.suggestion)];
        q.value = suggestion.query + (result.intent?.language ? ' in ' + result.intent.language : ''); identity = suggestion.identity; literal = false; run('push'); q.focus();
      }));
      const suggestions = $('abp-suggestions');
      const action = (label, callback) => {
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = label;
        button.addEventListener('click', callback);
        suggestions.append(button);
      };
      if (result.intent) {
        const note = document.createElement('p');
        note.className = 'abp-intent-note';
        note.append('Interpreted search: ');
        const terms = document.createElement('span');
        terms.setAttribute('translate', 'no');
        terms.textContent = result.intent.query + (result.intent.language ? ' · ' + result.intent.language : '');
        note.append(terms); suggestions.prepend(note);
        action('Search original wording', () => { literal = true; nodeLimit = 30; run('push'); q.focus(); });
        action('Edit interpreted search', () => {
          q.value = result.intent.query + (result.intent.language ? ' in ' + result.intent.language : '');
          literal = false; nodeLimit = 30; run('push'); q.focus();
        });
      } else if (literal) {
        action('Interpret natural-language query', () => { literal = false; nodeLimit = 30; run('push'); q.focus(); });
      }
      setURL(historyMode, filters, previousScroll);
      if (!q.value.trim() && ![cat.value, lang.value, country.value, legacyTier, form.value, identity].some(Boolean)) {
        displayUi(status, "findSearchReady", "{total} works · Search", {total: data.works.length});
        more.hidden = true;
        return;
      }
      displayUi(status, "findCountOnly", "{total} works", {total: hits.length});
      renderMore();
      if (!hits.length) offerFilterRemoval();
    }

    // Save only ordinary same-tab work links. Material can replace history.state
    // during navigation, so keep a short-lived copy in this tab, never in the link.
    out.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest('a[href]');
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      const target = new URL(link.href);
      if (target.origin !== siteRoot.origin || !target.pathname.startsWith(siteRoot.pathname) ||
          target.pathname === location.pathname) return;
      const entry = { href: location.href, y: window.scrollY, time: Date.now() };
      try { sessionStorage.setItem(findReturnKey, JSON.stringify(entry)); }
      catch { history.replaceState({ ...history.state, abpFindReturn: entry }, ''); }
    }, true);

    more.addEventListener("click", renderMore);
    combine?.addEventListener("change", () => { clearTimeout(timer); run(false, explicitlyRequested); });
    const submit = () => { clearTimeout(timer); run('push', true); };
    $("abp-exact-submit").addEventListener('click', submit);
    fullButton.addEventListener('click', () => { forceFull = true; submit(); });
    retry.addEventListener('click', () => { if (retryExact) { clearTimeout(timer); run('push'); } else submit(); });
    clearFilters?.addEventListener("click", () => {
      clearTimeout(timer);
      [cat, lang, country, form].forEach(select => { select.value = ""; });
      legacyTier = "";
      identity = "";
      nodeLimit = 30;
      q.focus();
      run("push");
    });
    $("abp-clear-legacy-tier")?.addEventListener("click", () => {
      legacyTier = '';
      const url = new URL(location.href);
      url.searchParams.delete('tier');
      history.replaceState(history.state, '', url);
      committedURL = url.href;
      searchLocation = url;
      if (filterPanel) filterPanel.open = true;
      country.focus();
      run('replace');
    });
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });

    let timer;
    const debounced = () => { identity = ''; literal = false; nodeLimit = 30; forceFull = false; clearTimeout(timer); timer = setTimeout(() => run('replace'), 140); };
    q.addEventListener("input", debounced);
    [cat, lang, country, form].forEach((el) => el.addEventListener("change", () => { clearTimeout(timer); run('push'); }));
    document.addEventListener("abp-languagechange", () => {
      if (!root.isConnected) return;
      updateCountryLabels();
      for (const select of [cat, lang, country, form]) {
        for (const option of select.querySelectorAll("[data-unavailable]")) updateUnavailableLabel(option);
      }
      run(false, explicitlyRequested);
    });
    window.abpFindHistory = event => {
      if (!root.isConnected) return;
      const next = new URL(location.href), before = searchLocation;
      searchLocation = next;
      if (next.pathname !== before.pathname || next.pathname !== themePath) return;
      if (next.hash !== before.hash || next.search === before.search) return;
      // Query-only history belongs to Find. Don't let Material fetch a new
      // document and replace the input while the next search is being typed.
      event.stopImmediatePropagation();
      clearTimeout(timer);
      committedURL = next.href;
      restore();
      const targetY = event.state?.abpFindY ?? event.state?.y;
      const restored = run(false, true);
      const revision = sequence;
      if (Number.isFinite(targetY)) void restored.then(() => {
        if (revision === sequence && root.isConnected && location.href === next.href) {
          window.scrollTo({ top: targetY, behavior: 'instant' });
        }
      });
    };
    // Preserve text and available filters entered while the lazy index/worker
    // was loading; restoring URL defaults must not erase an early keystroke.
    const draft = { query: q.value, category: cat.value };
    restore();
    q.value = draft.query; cat.value = draft.category;
    if (draft.query !== (initialParams.get('w') || '')) { identity = ''; literal = false; }
    const matchesInitialQuery = draft.query === (initialParams.get('w') || '');
    const returnHref = location.href;
    const traversed = returnPopURL === returnHref ||
      performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    returnPopURL = undefined;
    let returnEntry = history.state?.abpFindReturn;
    if (returnEntry) {
      const { abpFindReturn, ...remainingState } = history.state;
      history.replaceState(remainingState, '');
    }
    try {
      returnEntry ??= JSON.parse(sessionStorage.getItem(findReturnKey));
      sessionStorage.removeItem(findReturnKey);
    } catch { /* navigation remains native when session storage is unavailable */ }
    if (!traversed || !(Date.now() - returnEntry?.time < 30 * 60 * 1000)) returnEntry = null;
    if (matchesInitialQuery && returnEntry?.href === returnHref && Number.isFinite(returnEntry.y)) {
      pendingReturn = { ...returnEntry, query: q.value };
    }
    run(matchesInitialQuery ? false : 'replace', matchesInitialQuery);
    if (!pendingReturn && !location.hash && document.activeElement === document.body &&
        window.matchMedia("(hover: hover) and (pointer: fine)").matches) q.focus();
  }

  /* collapse the "jump to form" chips on phones & tablets; keep them open on desktop */
  function initJumpbox() {
    if (!window.matchMedia("(max-width: 60em)").matches) return;
    document.querySelectorAll("details.abp-jumpbox[open]").forEach((d) => d.removeAttribute("open"));
    document.querySelectorAll(".abp-jumpbox .abp-jump a").forEach((a) =>
      a.addEventListener("click", () => a.closest("details").removeAttribute("open"))
    );
  }

  function init() {
    initJumpbox();
    initFinder();
  }

  if (window.document$ && typeof window.document$.subscribe === "function") {
    window.document$.subscribe(init);
  } else {
    document.addEventListener("DOMContentLoaded", init);
  }
})();
