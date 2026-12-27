/* Pure deterministic engine, shared by the worker and Node coverage tests. */
import { romanizeIndic, phoneticKey } from './search-normalize.mjs';
export function normalize(value) {
  return String(value).normalize('NFKC').toLowerCase()
    .replace(/\p{Script=Latin}[\u0300-\u036f]*/gu, part => part.normalize('NFD').replace(/[\u0300-\u036f]/gu, ''));
}
export const tokens = value => normalize(value).match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const phrase = value => tokens(value).join(' ');
const devotionalHonorifics = ['shri','shree','sri','श्री','শ্রী','શ્રી','శ్రీ','ಶ್ರೀ','ஸ்ரீ','ஶ்ரீ','ശ്രീ','ਸ੍ਰੀ','ਸ਼੍ਰੀ'].map(phrase);
const union = lists => new Set(lists.flatMap(list => [...list]));
const intersection = (a, b) => new Set([...a].filter(value => b.has(value)));
const broadRelations = new Set(['FORM_OF', 'REGIONAL_FORM_OF', 'MANIFESTATION_OF', 'AVATAR_OF', 'WORSHIPPED_AS']);

export function editDistance(a, b, limit = 1) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
    if (Math.min(...next) > limit) return limit + 1;
    prev = next;
  }
  return prev[b.length];
}

export class SearchEngine {
  constructor(compact, index) {
    if (index.version !== 1) throw new Error('Unsupported search index version');
    this.data = compact;
    this.workRows = new Map(compact.works.map((w, i) => [w[6], i]));
    this.index = index;
    this.entities = new Map(index.entities.map(e => [e.id, e]));
    this.nodes = new Map(index.nodes.map(n => [n.id, n]));
    this.nodeNames = index.nodes.map(n => phrase(n.name));
    this.groupKeys = compact.places.map(place => phrase(place[2].split(' › ',1)[0]));
    this.recordedLanguages = compact.langs.map(phrase);
    this.recordedForms = compact.forms.map(phrase);
    this.formMatches = new Map(index.forms.map(form => {
      const variants = [form.name, ...form.aliases].map(phrase);
      return [phrase(form.name), new Set(this.recordedForms.flatMap((name, i) =>
        variants.some(v => (' ' + name + ' ').includes(' ' + v + ' ')) ? [i] : []))];
    }));
    this.recordedForms.forEach((name, i) => {
      if (!this.formMatches.has(name)) this.formMatches.set(name, new Set());
      this.formMatches.get(name).add(i);
    });
    this.titles = compact.works.map(w => phrase(w[0]));
    this.titleRows = new Map();
    this.titles.forEach((title, i) => {
      if (!this.titleRows.has(title)) this.titleRows.set(title, []);
      this.titleRows.get(title).push(i);
    });
    this.vocabulary = Object.keys(index.postings).sort();
    this.aliases = new Map();
    const add = (text, value) => {
      const key = phrase(text);
      if (!key) return;
      if (!this.aliases.has(key)) this.aliases.set(key, []);
      this.aliases.get(key).push(value);
    };
    index.aliases.forEach(a => add(a.text, a));
    index.forms.forEach(form => [form.name, ...form.aliases].forEach(text => add(text, { text, form: form.name })));
    index.languages.forEach(language => [language.name, ...language.aliases].forEach(text => add(text, { text, languageFilter: language.name })));
    this.aliasKeys = [...this.aliases.keys()];
    this.phoneticAliases = new Map();
    for (const key of this.aliasKeys) {
      const phonetic = phoneticKey(key);
      if (!phonetic || !this.aliases.get(key).some(a => a.entity)) continue;
      if (!this.phoneticAliases.has(phonetic)) this.phoneticAliases.set(phonetic, []);
      this.phoneticAliases.get(phonetic).push(key);
    }
    this.allRows = Array.from({ length: compact.works.length }, (_, i) => i);
    this.facets = { category: new Map(), language: new Map(), form: new Map(), tier: new Map(), country: new Map() };
    compact.works.forEach((work, i) => {
      for (const [key, value] of Object.entries({ category: compact.places[work[5]][1], language: work[2], form: work[3], tier: work[4] })) {
        if (!this.facets[key].has(value)) this.facets[key].set(value, new Set());
        this.facets[key].get(value).add(i);
      }
      const countries = this.countryCodes(work);
      for (const code of countries.length ? countries : ['unverified']) {
        if (!this.facets.country.has(code)) this.facets.country.set(code, new Set());
        this.facets.country.get(code).add(i);
      }
    });
  }

  countryCodes(work) {
    return Array.isArray(work[7]) ? work[7] : this.data.countries?.baseline ? [this.data.countries.baseline] : [];
  }

  // An honorific can qualify only an exact, reviewed identity alias,
  // never an unrecognised word, form, work or speculative identity.
  honorificIdentities(key) {
    const prefix = devotionalHonorifics.find(name => key.startsWith(name + ' ') || (!/^[a-z]+$/.test(name) && !key.includes(' ') && key.startsWith(name)));
    if (!prefix) return null;
    const aliases = this.aliases.get(key.slice(prefix.length).trim()) || [];
    const identities = aliases.filter(item => item.entity && ['verified','canonical'].includes(item.status));
    return identities.length && !aliases.some(item => item.work || item.form || item.languageFilter || (item.entity && !['verified','canonical'].includes(item.status))) ? identities : null;
  }

  resolve(query) {
    const words = tokens(query), consumed = new Set(), matches = [];
    const literalTitle = this.titleRows.has(words.join(' '));
    // Longest phrases first: "Shyam Baba" is not the unqualified name "Shyam".
    for (let length = Math.min(8, words.length); length >= 1; length--) {
      for (let start = 0; start + length <= words.length; start++) {
        if (Array.from({ length }, (_, i) => start + i).some(i => consumed.has(i))) continue;
        const key = words.slice(start, start + length).join(' ');
        let candidates = this.aliases.get(key), corrected = false;
        if (!candidates && !literalTitle) candidates = this.honorificIdentities(key);
        if (!candidates && /[^a-z ]/.test(key)) {
          candidates = this.aliases.get(phrase(romanizeIndic(key)));
          corrected = Boolean(candidates);
        }
        if (!candidates && key.length >= 5 && /^[a-z ]+$/.test(key)) {
          const similar = this.aliasKeys.filter(alias => Math.abs(alias.length - key.length) <= 1 && /^[a-z ]+$/.test(alias) && editDistance(key, alias) <= 1);
          // Never guess between different corrections. One correction can still
          // intentionally refer to several identities (e.g. Balaji).
          if (similar.length === 1) { candidates = this.aliases.get(similar[0]); corrected = true; }
        }
        if (!candidates) {
          const alternatives = this.phoneticAliases.get(phoneticKey(key)) || [];
          // A phonetic variant is allowed only when every verified candidate
          // belongs to the same identity; otherwise request a clearer spelling.
          const values = alternatives.flatMap(alias => this.aliases.get(alias).filter(a => a.entity));
          if (new Set(values.map(a => a.entity)).size === 1) { candidates = values; corrected = true; }
        }
        if (!candidates) continue;
        const identities = candidates.filter(c => c.entity);
        const works = candidates.filter(c => c.work);
        const structured = candidates.filter(c => c.form || c.languageFilter);
        const useful = works.length ? works : identities.length ? identities : structured.length ? structured : candidates;
        matches.push(...useful.map(candidate => ({ ...candidate, corrected, input: key })));
        for (let i = start; i < start + length; i++) consumed.add(i);
      }
    }
    return { matches, residual: words.filter((_, i) => !consumed.has(i)), words };
  }

  wordRows(word, partial = false) {
    const read = key => Object.hasOwn(this.index.postings, key) ? this.index.postings[key] : null;
    const exact = read(word) || read(phrase(romanizeIndic(word)));
    if (exact) return new Set(exact);
    const prefix = partial && this.prefixRows(word);
    if (prefix) return prefix;
    if (word.length >= 5 && /^[a-z]+$/.test(word)) {
      const fuzzy = this.vocabulary.filter(key => Math.abs(key.length - word.length) <= 1 && editDistance(word, key) <= 1);
      if (fuzzy.length === 1) return new Set(this.index.postings[fuzzy[0]]);
    }
    return new Set();
  }

  prefixRows(word) {
    const keys = word.length >= 2 ? this.vocabulary.filter(key => key.startsWith(word)) : [];
    return keys.length ? union(keys.map(key => this.index.postings[key])) : null;
  }

  connected(id, direction) {
    const visited = new Set([id]), queue = [{ id, depth: 0 }], result = [];
    while (queue.length) {
      const current = queue.shift();
      if (current.depth >= 8) continue;
      for (const edge of this.index.relationships) {
        if (!broadRelations.has(edge.type) || edge[direction === 'parents' ? 'from' : 'to'] !== current.id) continue;
        const next = edge[direction === 'parents' ? 'to' : 'from'];
        if (visited.has(next)) continue;
        visited.add(next);
        const value = { id: next, type: edge.type, source: edge.source, depth: current.depth + 1, edgeFrom: edge.from, edgeTo: edge.to };
        result.push(value); queue.push(value);
      }
    }
    return result;
  }

  // Bounded grammar; never infer religious relationships or reinterpret exact titles.
  interpretIntent(query) {
    const original = phrase(query);
    if (!original || original.length > 300 || this.titleRows.has(original) || this.aliases.has(original)) return null;
    let core = original, language = '';
    const identity = value => (this.aliases.get(value) || this.honorificIdentities(value))?.some(a => a.entity);
    const form = value => this.aliases.get(value)?.some(a => a.form);
    core = core.replace(/^(?:please )?(?:find(?: me)?|show me|search for|look for|i am looking for|i want to find) /, '');
    if (/^मुझे .+ (?:दिखाओ|दिखाइए)$/.test(core)) core = core.replace(/^मुझे /, '').replace(/ (?:दिखाओ|दिखाइए)$/, '');
    for (const item of this.index.languages) {
      for (const alias of [item.name, ...item.aliases]) {
        const key = phrase(alias);
        const suffix = [' in ' + key, ' ' + key + ' में'].find(s => core.endsWith(s) && core.length > s.length);
        if (!suffix) continue;
        core = core.slice(0, -suffix.length); language = item.name; break;
      }
      if (language) break;
    }
    // Generic prayer requests are not a canonical form. Require a verified identity.
    const generic = core.match(/^(?:prayers?|devotional works?) (?:for|of|to) (.+)$/) ||
      core.match(/^(.+) (?:prayers?|devotional works?)$/);
    if (generic && identity(generic[1])) core = generic[1];
    const hindi = core.match(/^(.+) (?:की|के|का) (.+)$/);
    if (hindi && identity(hindi[1]) && (form(hindi[2]) || ['प्रार्थना','प्रार्थनाएँ'].includes(hindi[2]))) {
      core = hindi[1] + (form(hindi[2]) ? ' ' + hindi[2] : '');
    }
    const plural = core.match(/^(.+) (aartis|bhajans|mantras|stotras|chalisas|kirtans)$/);
    if (plural && identity(plural[1]) && form(plural[2].slice(0, -1))) core = plural[1] + ' ' + plural[2].slice(0, -1);
    const words = tokens(core);
    const known = this.titleRows.has(core) || words.some((_, i) =>
      words.slice(i, i + 8).some((_, j) => this.aliases.get(words.slice(i, i + j + 1).join(' '))?.some(a => a.entity || a.work || a.node || a.form)));
    if (!known || (!language && core === original)) return null;
    return { query: core, language };
  }

  // Last-resort, whole-title spelling recovery. Exact and existing positive
  // results retain their original ranking, including identity relationships.
  // Use at most two smallest exact-token postings, not fuzzy posting unions.
  recoverTitle(full, filters, intent) {
    if (filters.literal || !full || full.length > 180 || this.titleRows.has(full) || this.aliases.has(full)) return [];
    const words = full.split(' ');
    if (words.length < 2 || words.length > 20 || !words.some(word => /^[a-z]{4,}$/.test(word))) return [];
    const anchor = word => /^[a-z]{3,}$/.test(word) || /^\d+$/.test(word);
    const anchors = [...new Set(words.filter(anchor))]
      .map(word => this.index.postings[word]).filter(Array.isArray)
      .sort((a, b) => a.length - b.length).slice(0, 2);
    const rows = new Set();
    for (const list of anchors) {
      if (list.length > 4096) continue;
      for (const row of list) rows.add(row);
    }
    const titles = new Set(), recovered = [];
    for (const row of rows) {
      const title = this.titles[row];
      if (Math.abs(title.length - full.length) > 1) continue;
      const other = title.split(' ');
      if (other.length !== words.length) continue;
      const changed = [];
      for (let i = 0; i < words.length; i++) if (words[i] !== other[i]) changed.push(i);
      if (changed.length !== 1) continue;
      const i = changed[0], before = words[i], after = other[i];
      if (!/^[a-z]{4,}$/.test(before) || !/^[a-z]{5,}$/.test(after) || editDistance(before, after) !== 1) continue;
      // The remaining words are exact context; never replace a known
      // religious identity with a different name merely by edit distance.
      if (!words.some((word, j) => j !== i && anchor(word))) continue;
      let knownIdentity = false;
      for (let start = Math.max(0, i - 7); start <= i && !knownIdentity; start++) {
        for (let end = i + 1; end <= Math.min(words.length, start + 8); end++) {
          if ((this.aliases.get(words.slice(start, end).join(' ')) || []).some(a => a.entity)) {
            knownIdentity = true; break;
          }
        }
      }
      if (knownIdentity) continue;
      const work = this.data.works[row];
      if (filters.identity && !(this.index.entityWorks[filters.identity] || []).includes(row)) continue;
      if (filters.category && this.data.places[work[5]][1] !== Number(filters.category)) continue;
      if (filters.language !== undefined && filters.language !== '' && work[2] !== Number(filters.language)) continue;
      if (filters.tier && work[4] !== filters.tier) continue;
      if (filters.country && !this.facets.country.get(filters.country)?.has(row)) continue;
      if (filters.form && !this.formMatches.get(phrase(filters.form))?.has(work[3])) continue;
      if (intent?.language && !(' ' + this.recordedLanguages[work[2]] + ' ').includes(' ' + phrase(intent.language) + ' ')) continue;
      titles.add(title);
      recovered.push({ index: row, score: 400, titleSpellingRecovery: true, reason: 'Possible work-title match (one-letter spelling difference; review title)' });
      if (titles.size > 8 || recovered.length > 32) return [];
    }
    return recovered;
  }

  search(query, filters = {}) {
    const began = performance.now(), intent = filters.literal ? null : this.interpretIntent(query);
    const effectiveQuery = intent?.query ?? query;
    const parsed = this.resolve(effectiveQuery), full = phrase(effectiveQuery);
    let ids = [...new Set(parsed.matches.filter(m => m.entity).map(m => m.entity))];
    if (filters.identity && this.entities.has(filters.identity)) ids = [filters.identity];
    const identities = ids.map(id => {
      const matched = parsed.matches.find(m => m.entity === id);
      return { ...this.entities.get(id), matched: matched?.text || this.entities.get(id).name,
        corrected: Boolean(matched?.corrected), ambiguous: ids.length > 1 || Boolean(matched?.scope?.startsWith('ambiguous')),
        parents: this.connected(id, 'parents'), children: this.connected(id, 'children') };
    });
    const direct = union(ids.map(id => this.index.entityWorks[id] || []));
    const parentIds = union(ids.map(id => this.connected(id, 'parents').map(p => p.id)));
    const childIds = union(ids.map(id => this.connected(id, 'children').map(p => p.id)));
    const parent = union([...parentIds].map(id => this.index.entityWorks[id] || []));
    const child = union([...childIds].map(id => this.index.entityWorks[id] || []));
    const nodeMatches = parsed.matches.filter(m => m.node).map(m => this.nodes.get(m.node)).filter(Boolean);
    const nodeRows = union(nodeMatches.map(n => n.works));
    const workMatches = new Set(parsed.matches.filter(m => m.work).map(m => this.workRows.get(m.work)).filter(i => i !== undefined));
    const formNames = parsed.matches.filter(m => m.form).map(m => phrase(m.form));
    if (filters.form) formNames.push(phrase(filters.form));
    const languages = parsed.matches.filter(m => m.languageFilter).map(m => phrase(m.languageFilter));
    // For identity and identity-plus-form discovery, prefer the existing curated devotional section
    // to incidental title mentions without changing candidate records or relations.
    const deityDiscovery = ids.length > 0 && parsed.matches.length > 0 && !parsed.residual.length && parsed.matches.every(m => m.entity || m.form || m.languageFilter);
    const curatedGroups = identityIds => new Set([...identityIds].flatMap(id => this.entities.get(id)?.groups || []).map(phrase));
    const primaryGroups = deityDiscovery ? curatedGroups(ids) : new Set();
    const childGroups = deityDiscovery ? curatedGroups(childIds) : new Set();
    let candidates = workMatches.size ? workMatches : ids.length ? union([direct, parent, child]) : nodeMatches.length ? nodeRows : null;
    for (let i = 0; i < parsed.residual.length; i++) {
      const set = this.wordRows(parsed.residual[i], i === parsed.residual.length - 1);
      candidates = candidates ? intersection(candidates, set) : set;
    }
    const constrain = set => { candidates = candidates ? intersection(candidates, set) : set; };
    for (const name of formNames) constrain(union([...(this.formMatches.get(name) || [])].map(id => this.facets.form.get(id) || [])));
    if (languages.length) constrain(union(this.recordedLanguages.flatMap((name, id) =>
      languages.some(language => (' ' + name + ' ').includes(' ' + language + ' ')) ? [this.facets.language.get(id) || []] : [])));
    if (intent?.language) constrain(union(this.recordedLanguages.flatMap((name, id) =>
      (' ' + name + ' ').includes(' ' + phrase(intent.language) + ' ') ? [this.facets.language.get(id) || []] : [])));
    if (filters.category) constrain(this.facets.category.get(Number(filters.category)) || new Set());
    if (filters.language !== undefined && filters.language !== '') constrain(this.facets.language.get(Number(filters.language)) || new Set());
    if (filters.tier) constrain(this.facets.tier.get(filters.tier) || new Set());
    const countryRows = filters.country ? this.facets.country.get(filters.country) || new Set() : null;
    if (countryRows) constrain(countryRows);
    if (!candidates) candidates = new Set(full || Object.entries(filters).some(([key, value]) => !['nodeLimit', 'literal'].includes(key) && Boolean(value)) ? this.allRows : []);
    for (const row of this.titleRows.get(full) || []) candidates.add(row);
    const hits = [], seen = new Set();
    for (const index of candidates) {
      const work = this.data.works[index], place = this.data.places[work[5]];
      if (filters.category && place[1] !== Number(filters.category)) continue;
      if (filters.language !== undefined && filters.language !== '' && work[2] !== Number(filters.language)) continue;
      if (filters.tier && work[4] !== filters.tier) continue;
      if (countryRows && !countryRows.has(index)) continue;
      const recordedLanguage = this.recordedLanguages[work[2]];
      // Even exact-title candidates must respect an explicit intent language.
      if (intent?.language && !(' ' + recordedLanguage + ' ').includes(' ' + phrase(intent.language) + ' ')) continue;
      const exactTitle = this.titles[index] === full;
      if (!exactTitle && languages.length && !languages.some(name => (' ' + recordedLanguage + ' ').includes(' ' + name + ' '))) continue;
      const requiredForms = exactTitle ? filters.form ? [phrase(filters.form)] : [] : formNames;
      if (!requiredForms.every(name => this.formMatches.get(name)?.has(work[3]))) continue;
      if (seen.has(work[6])) continue;
      seen.add(work[6]);
      const title = this.titles[index];
      const exact = full && title === full, titleMatch = full && title.includes(full);
      // Respect explicit language/form filters and exact titles first. A
      // leading honorific is not an adaptation, and a descriptive variant
      // should not outrank a plain title in the requested language.
      const honorific = titleMatch && !exact && full.includes(' ') &&
        title.replace(/^(?:(?:shri|shree|sri|श्री) )+/, '') === full;
      const variant = titleMatch && !exact && !honorific &&
        /^(?:screen rendition|film rendition|commentary|explained)(?: |$)/.test(title.slice(title.indexOf(full) + full.length).trim());
      const group = deityDiscovery ? this.groupKeys[work[5]] : '';
      const primaryGroup = deityDiscovery && direct.has(index) && primaryGroups.has(group);
      const relatedGroup = deityDiscovery && child.has(index) && childGroups.has(group);
      const score = exact ? 1500 : honorific ? 1450 : workMatches.has(index) ? 1400 : primaryGroup ? 1350 : relatedGroup ? 1300 : variant ? 1120 : titleMatch ? 1200 : direct.has(index) ? 900 : child.has(index) ? 600 : parent.has(index) ? 300 : 500;
      const reason = exact ? 'Exact work title' : honorific ? 'Work title with honorific' : workMatches.has(index) ? 'Verified alternative work title' : primaryGroup ? 'Recorded devotional section for this deity' : relatedGroup ? 'Recorded devotional section for a verified related form' : variant ? 'Adaptation or commentary' : titleMatch ? 'Work title match' : direct.has(index)
        ? `Matched through alternate name: ${identities.map(e => e.matched).join(' / ')}`
        : parent.has(index) ? `Broader related deity: ${[...parentIds].map(id => this.entities.get(id).name).join(' / ')}`
        : child.has(index) ? 'Verified related devotional form' : nodeRows.has(index) ? 'Canonical section match' : 'Title, hierarchy or recorded metadata match';
      hits.push({ index, score, reason });
    }
    if (!hits.length) hits.push(...this.recoverTitle(full, filters, intent));
    hits.sort((a, b) => b.score - a.score || a.index - b.index);
    const queryWords = parsed.words;
    const matchingNodeIds = new Set(nodeMatches.map(n => n.id));
    const nodeHits = this.index.nodes.filter((n, i) => matchingNodeIds.has(n.id) || full && queryWords.every(w => this.nodeNames[i].includes(w)))
      .filter(n => !filters.category || n.category === Number(filters.category));
    const nodes = nodeHits.slice(0, Math.max(30, Math.min(10000, Number(filters.nodeLimit) || 30)));
    return { hits, identities, nodes, nodeCount: nodeHits.length, parsed: { forms: formNames, languages, residual: parsed.residual },
      intent, suggestions: this.suggest(effectiveQuery), elapsedMs: performance.now() - began };
  }

  suggest(query) {
    const key = phrase(query);
    if (key.length < 2) return [];
    const choices = [], seen = new Set();
    for (const alias of this.aliasKeys) {
      const prefix = alias.startsWith(key);
      const correctedPrefix = !prefix && key.length >= 5 && /^[a-z ]+$/.test(key) && editDistance(key, alias.slice(0, key.length + (alias.length > key.length ? 1 : 0))) <= 1;
      if (!prefix && !correctedPrefix) continue;
      for (const item of this.aliases.get(alias)) {
        if (!item.entity && !item.node && !item.work) continue;
        const id = item.entity || item.node || item.work;
        if (seen.has(id)) continue;
        seen.add(id);
        const entity = this.entities.get(item.entity);
        const parent = item.entity && this.connected(item.entity, 'parents')[0];
        choices.push({ query: item.text, identity: item.entity || '',
          label: item.text + (parent ? ' — ' + this.entities.get(parent.id).name : entity && item.text !== entity.name ? ' — ' + entity.name : ''),
          corrected: !prefix });
      }
      if (choices.length >= 8) break;
    }
    const words = tokens(query);
    let rows;
    for (let i = 0; i < words.length; i++) {
      // The final word being typed is a prefix even when it also exists as
      // a complete word elsewhere (for example “Chal” and “Chalisa”).
      const prefix = i === words.length - 1 && this.prefixRows(words[i]);
      const set = prefix || this.wordRows(words[i]);
      rows = rows ? intersection(rows, set) : set;
    }
    const titles = new Set();
    for (const row of [...(rows || [])].slice(0, 256)) {
      if (!this.titles[row].includes(key) || titles.has(this.titles[row])) continue;
      titles.add(this.titles[row]);
      const title = this.data.works[row][0];
      choices.push({ query: title, identity: '', label: title, corrected: false });
      if (choices.length >= 8) break;
    }
    return choices.slice(0, 8);
  }
}
