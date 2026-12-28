/* Central interface translation catalogue plus safe sacred-title transliteration. */
(() => {
  "use strict";

  const STORAGE_KEY = "abp-language";
  // Retire only Website Translator state. Never clear auth, favourites or Japa.
  try { localStorage.removeItem("abp-google-translate-consent-v1"); } catch { /* blocked storage */ }
  const retiredBase = new URL("../", document.currentScript.src).pathname;
  for (const path of new Set(["/", retiredBase])) {
    for (const domain of ["", `; domain=${location.hostname}`, `; domain=.${location.hostname}`]) {
      document.cookie = `googtrans=; Max-Age=0; path=${path}${domain}; SameSite=Lax`;
    }
  }
  const order = ["en", "hi", "mr", "gu", "bn", "pa", "te", "kn", "ml", "ta"];
  const localeNames = {
    en: "English", hi: "हिन्दी", mr: "मराठी", gu: "ગુજરાતી", bn: "বাংলা",
    pa: "ਪੰਜਾਬੀ", te: "తెలుగు", kn: "ಕನ್ನಡ", ml: "മലയാളം", ta: "தமிழ்",
  };
  const FALLBACK = {
    readerShortcuts: "Reading shortcuts",
    readerShortcutFirst: "Jump to first passage",
    readerShortcutListen: "Jump to listening controls",
    readerShortcutSources: "Jump to edition sources",
    readerResumeTitle: "Resume your books",
    readerResumeDescription: "Return to your latest marked passage in each edition. Only explicit read marks and your most recent saved bookmark are included, from this browser. To remove a mark, open its passage and use Mark passage unread or Remove bookmark.",
    readerResumeList: "Recently marked editions",
    readerResumeShelf: "Open Personal Saved Shelf",
    readerResumeMarkedRead: "Marked read",
    readerResumeBookmarked: "Bookmarked",
    readerResumeUnavailable: "Saved reading marks are unavailable in this browser.",
    readerResumeEmpty: "No recently marked passages remain.",
    readerResumeFinding: "Finding your saved passages…",
    readerResumeOne: "{count} edition ready to resume.",
    readerResumeMany: "{count} editions ready to resume.",
    readerResumeNoPassages: "No saved passages match the editions currently available.",
    readerResumeLinksUnavailable: "Passage links are unavailable. Reconnect and reopen this panel to try again.",
    readerCatalogueSummary: "Language, translations and recordings",
    readerCatalogueSummaryActive: "Language, translations and recordings · {count} active",
    readerCatalogueCount: "{shown} of {total} hosted editions shown.",
    readerCatalogueNoMatch: "{shown} of {total} hosted editions shown. No matching editions. Try a shorter title or clear the filters.",
    readerCatalogueSearchAria: "Find a Sacred Reader edition",
    readerCatalogueSearchLabel: "Find a Reader edition",
    readerCataloguePlaceholder: "Search by book title",
    readerCatalogueClear: "Clear",
    readerCatalogueHostedLanguage: "Hosted text language",
    readerCatalogueAnyLanguage: "Any language",
    readerCatalogueTranslations: "Reviewed passage translations",
    readerCatalogueAnyCoverage: "Any coverage",
    readerCatalogueAtLeastOne: "At least one reviewed passage",
    readerCatalogueRecordings: "Authentic human recordings",
    readerCataloguePartial: "Partial Reader edition",
    readerCatalogueSeparate: "Separate short witness",
    readerCatalogueNoRecording: "No verified recording available",
    readerCatalogueCoverageNote: "Translation and recording filters indicate available coverage, not complete books. Device read-aloud and external editions are not counted.",
    readerCatalogueAtLeastOneIn: "At least one in {language}",
    readerCatalogueAwadhiMixed: "{language} (including mixed texts)",
    panchangBootError: "Panchanga calculation could not be loaded.",
    panchangBootRetry: "Retry Panchang",
    panchangBootLoading: "Loading Panchang…",
    panchangBootInitial: "Calculating today’s Panchang…",
    panchangBootConverter: "Choose a date and conversion direction.",
    localTranslationScope: "Choose an in-site language. Untranslated passages retain their original wording; full-text coverage is being expanded.",
    localPackCount: "Registered local prose entries loaded (not full-text coverage):",
    localPackUnavailable: "Local prose pack unavailable. Original wording is retained.",
    language: "Language", close: "Close", original: "Original", loading: "Loading…",
    showMore: "Show more", chooseLetter: "Choose a starting letter", other: "Other",
    shown: "shown", noWorks: "No works begin with this selection", errorIndex: "Could not load the works index.",
    category: "Category", currentCount: "Current count", tapToCount: "Tap to count +1",
    lastTapUndone: "Last tap undone", freshQuestion: "Start a fresh session? Today’s total will be kept.",
    resetQuestion: "Reset the current session and today’s total? This cannot be undone.",
    myFavourites: "My Favourites", account: "Account", signIn: "Sign in", signInGoogle: "Sign in with Google",
    signOut: "Sign out", addFavourite: "Add to favourites", removeFavourite: "Remove from favourites",
    favourites: "favourites", installApp: "Install App", listen: "Listen",
    firebaseNotConfigured: "Google sign-in is not configured yet.", popupBlocked: "The sign-in popup was blocked.",
    networkError: "A network error occurred.", sessionExpired: "Your session expired. Please sign in again.",
    signInFailed: "Sign-in could not be completed.", signOutFailed: "Sign-out could not be completed.", signedOut: "You have signed out.",
    titleTransliterationNote: "Sacred work names use script transliteration. The original title remains available underneath.",
    findReady: "{total} works · Enter a title or choose a filter.",
    findExactOne: "{total} exact result · {shown} shown",
    findExactMany: "{total} exact results · {shown} shown",
    findResultCount: "{total} works · {shown} shown",
    findCountOnly: "{total} works",
    findSearchReady: "{total} works · Search",
    findMore: "Show more ({remaining})",
    findSectionsMore: "Show more sections ({remaining})",
    findUnknownFilter: "Unavailable filter: {label}",
    findRemoveFilter: "Remove {label}: {value}",
    findRemoveOldTier: "Remove old tier filter",
    findRemoveIdentity: "Remove identity filter",
    findExactLookup: "Looking up exact catalogue titles…",
    findOriginalLookup: "Original reference available. Looking up exact entries…",
    findExactUnavailable: "Exact-title lookup is unavailable. Retry it or choose Search full catalogue.",
    findExactOffline: "You’re offline and this exact-title index is unavailable. Reconnect and retry. Your search is still here.",
    findRetryExact: "Retry exact-title lookup",
    findRetry: "Retry search",
    findFullOffline: "You’re offline. Reconnect and retry. Your search is still here.",
    findOriginalOther: "See the original reference above. Search the full catalogue for other editions and variants.",
    findNoExact: "No exact title found. Press Search for related works and other spellings.",
    findPossibleTitle: "Possible work-title match (one-letter spelling difference; review title)",
    favouritesReviewHeading: "Review older unsynchronized favourites",
    favouritesReviewExplanation: "An earlier version may have saved these entries from another device’s old cache. Restore a favourite only if you still want it. Discard removes only its uncertain local copy; it does not delete anything on your account.",
    favouritesRestore: "Restore favourite",
    favouritesDiscard: "Discard local copy",
    favouritesRestoreLabel: "Restore favourite: {title}",
    favouritesDiscardLabel: "Discard local copy: {title}",
    favouritesCount: "{total} favourites",
    favouritesGuestCopyHeading: "Copy guest favourites",
    favouritesGuestCopyExplanation: "Copy favourites saved as a guest to this signed-in account. Guest copies stay on this device. Choosing Copy again can restore items previously removed from this account.",
    favouritesGuestCopyAction: "Copy guest favourites to this account",
    favouritesGuestCopyPending: "Copying…",
    favouritesGuestCopyComplete: "Copy request completed. Guest favourites remain on this device.",
    favouritesGuestCopyFailed: "Copy not confirmed. Guest favourites remain; reconnect and retry.",
  };
  const script = document.querySelector('script[src*="javascripts/abp-i18n.js"]');
  const rootUrl = script ? new URL("../", script.src) : new URL("./", location.href);
  const catalogueUrl = new URL("assets/i18n.json", rootUrl);
  const store = {
    get: () => { try { return localStorage.getItem(STORAGE_KEY); } catch (error) { return null; } },
    set: (value) => { try { localStorage.setItem(STORAGE_KEY, value); } catch (error) { /* private browsing */ } },
  };
  const chromeLabels = new Map([
    ["Home", "home"], ["Foreword", "foreword"], ["Disclaimer & Terms", "disclaimer"],
    ["Hindu Scriptures & Books Library", "library"], ["Scriptures & Books Library", "library"],
    ["Devotional Works", "index"], ["Integrated Master Index", "index"], ["Find a Work", "find"],
    ["A–Z Work Directory", "directory"], ["Japa / Devotional Counter", "japa"], ["My Favourites", "myFavourites"], ["Tools", "tools"],
  ]);
  const originalText = new WeakMap();
  let locales = Object.fromEntries(order.map((code) => [code, { name: localeNames[code], strings: {} }]));
  let categoryNames = {};
  let catalogueLoaded = false;
  let phrases = new Map(), contentUrls = {};
  const contentCache = new Map(), contentLoads = new Map();
  let languageReady = Promise.resolve();
  const phraseFor = source => contentCache.get(current)?.get(normalized(source)) || phrases.get(normalized(source))?.[current];
  function loadContent(code) {
    if (code === "en" || !contentUrls[code] || contentCache.has(code)) return Promise.resolve();
    if (contentLoads.has(code)) return contentLoads.get(code);
    let url;
    try {
      url = new URL(contentUrls[code], rootUrl);
      if (url.origin !== rootUrl.origin || !url.pathname.startsWith(rootUrl.pathname + "assets/translations/")) throw new Error("Invalid local language catalogue path");
    } catch (error) {
      console.warn("Local language catalogue path rejected", error);
      return Promise.resolve();
    }
    const pending = fetch(url.href).then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }).then(data => {
      if (data.language !== code || !data.translations || typeof data.translations !== "object" || Array.isArray(data.translations)) throw new Error("Invalid language catalogue");
      const entries = Object.entries(data.translations);
      if (entries.some(([key, value]) => !key.trim() || typeof value !== "string" || !value.trim())) throw new Error("Empty translation entry");
      contentCache.set(code, new Map(entries.map(([key, value]) => [normalized(key), value])));
    }).catch(error => {
      contentLoads.delete(code);
      console.warn(`Local ${code} text catalogue could not be loaded`, error);
    });
    contentLoads.set(code, pending);
    return pending;
  }
  const plainText = new WeakMap(), originalAttributes = new WeakMap(), messageBindings = new WeakMap();
  // The selected interface language is not a claim that every source passage
  // has been translated. Keep authored language attributes intact and label
  // recognizable English fallback and translated UI text at element scope.
  const runtimeLanguages = new WeakMap();
  const labelRuntimeLanguage = (node, language) => {
    const previous = runtimeLanguages.get(node);
    const attribute = node.getAttribute("lang");
    // Never overwrite author-specified tags, or changes made by a component.
    if (attribute !== null && previous !== attribute) {
      runtimeLanguages.delete(node);
      return;
    }
    if (!language || current === "en") {
      if (previous && previous === attribute) node.removeAttribute("lang");
      runtimeLanguages.delete(node);
      return;
    }
    if (attribute !== language) node.setAttribute("lang", language);
    runtimeLanguages.set(node, language);
  };
  function labelKeyLanguage(node, key) {
    const translated = locales[current]?.strings[key];
    const original = locales.en?.strings[key] || FALLBACK[key] || key;
    labelRuntimeLanguage(node, current !== "en" && translated && translated !== original ? current : "en");
  }
  const normalized = (value) => value.replace(/\s+/g, " ").trim().toLocaleLowerCase("en");
  const latinSource = (value) => /[A-Za-z]{2}/.test(value) && !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{M}\s]/u.test(value);
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  // Explicit data-i18n UI keys still apply; implicit phrases must respect source/private boundaries.
  const protectedText = 'script,style,noscript,svg,code,pre,input,textarea,option:not([value]),[contenteditable],.abp-work-title,.abp-work-original,[data-transliterate-ui],[data-category-name],.abp-account,#abp-account-summary,#abp-favourites-list,[lang="sa"],[translate="no"],.notranslate,.abp-language-grid,.abp-language-btn,[data-i18n-message],#abp-cat option[value]:not([value=""])';
  let implicitTranslationTouched = false;
  function translatePlainText(root) {
    // English is the authored source. No implicit text or attribute can
    // require restoration until this document has actually translated once.
    // Keep the original restoration path after any non-English pass, even
    // for detached nodes that a later component may reinsert.
    if (current === "en" && !implicitTranslationTouched) return;
    if (current !== "en") implicitTranslationTouched = true;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const elementLanguages = new Map(), authoredCache = new WeakMap();
    function authoredLanguage(element) {
      if (!element || element === document.documentElement) return null;
      if (authoredCache.has(element)) return authoredCache.get(element);
      const own = element.getAttribute("lang");
      const language = own !== null && own !== runtimeLanguages.get(element) ? own : authoredLanguage(element.parentElement);
      authoredCache.set(element, language);
      return language;
    }
    const noteLanguage = (element, language) => {
      if (!elementLanguages.has(element)) elementLanguages.set(element, new Set());
      elementLanguages.get(element).add(language);
    };
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(protectedText + ',[data-i18n],[data-i18n-value],[data-i18n-all]')) continue;
      const previous = plainText.get(node);
      const source = previous && node.nodeValue === previous.rendered ? previous.source : node.nodeValue;
      const entry = phraseFor(source);
      // A known translation can inherit the selected language; an untranslated
      // English source phrase must not be announced as Tamil, Hindi, etc.
      // Do not guess the language of original non-Latin text, sacred names,
      // authored-language elements, or protected/private input.
      const authored = current !== "en" ? authoredLanguage(parent) : null;
      if (current === "en" && runtimeLanguages.has(parent)) noteLanguage(parent, null);
      else if (current !== "en" && source.trim() && (!authored || authored === "en")) {
        const translated = current !== "en" && entry && normalized(entry) !== normalized(source);
        const englishSource = latinSource(source);
        if (translated || englishSource && (entry || previous || parent.closest("main"))) {
          noteLanguage(parent, translated ? current : "en");
        } else if (/\p{L}/u.test(source)) noteLanguage(parent, null);
      }
      if (!entry && !previous) continue;
      const value = current === "en" ? source : source.match(/^\s*/)[0] + (entry || source.trim()) + source.match(/\s*$/)[0];
      if (node.nodeValue !== value) node.nodeValue = value;
      plainText.set(node, {source, rendered: value});
    }
    root.querySelectorAll("[aria-label],[placeholder],[title],[alt]").forEach((element) => {
      // Static accessible labels may translate; input/textarea values never do.
      if (element.closest(protectedText.replace("input,textarea,", ""))) return;
      const saved = originalAttributes.get(element) || {};
      for (const attribute of ["aria-label", "placeholder", "title", "alt"]) {
        if (element.hasAttribute("data-i18n-" + (attribute === "aria-label" ? "aria" : attribute))) continue;
        const value = element.getAttribute(attribute);
        if (value === null) continue;
        const previous = saved[attribute];
        const source = previous && value === previous.rendered ? previous.source : value;
        const entry = phraseFor(source);
        // An attribute-only accessible name (e.g. input or image) also needs
        // the correct language. The aria-label takes precedence over other
        // hints, and entered input values are never read or changed.
        if (!element.textContent.trim() && attribute !== "title" &&
            (attribute === "aria-label" || !element.hasAttribute("aria-label"))) {
          const authored = authoredLanguage(element);
          if (current === "en" && runtimeLanguages.has(element)) noteLanguage(element, null);
          else if (current !== "en" && (!authored || authored === "en")) {
            const translated = entry && normalized(entry) !== normalized(source);
            if (translated || latinSource(source) && (entry || previous || element.closest("main"))) {
              noteLanguage(element, translated ? current : "en");
            }
          }
        }
        if (!entry && !previous) continue;
        const rendered = current === "en" ? source : entry || source;
        if (value !== rendered) element.setAttribute(attribute, rendered);
        saved[attribute] = {source, rendered};
      }
      originalAttributes.set(element, saved);
    });
    for (const [element, languages] of elementLanguages) {
      // Mixed direct text cannot truthfully have one language; leave it alone
      // rather than insert wrapper markup into controls or change the source.
      labelRuntimeLanguage(element, languages.size === 1 ? [...languages][0] : null);
    }
  }
  let current = store.get() || "en";
  if (!order.includes(current)) current = "en";

  const t = (key) => locales[current]?.strings[key] || locales.en?.strings[key] || FALLBACK[key] || key;
  const htmlText = (value) =>
    String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Dynamic UI sentences are translated with named parameters rather than
  // matching arbitrarily many rendered counts. Keep query/title data in
  // memory, not in translation markers, and never interpret values as HTML.
  function messageLanguage(key) {
    const translated = locales[current]?.strings[key];
    const original = locales.en?.strings[key] || FALLBACK[key] || key;
    return current !== "en" && translated && translated !== original ? current : "en";
  }
  function formatMessage(key, parameters = {}) {
    const language = messageLanguage(key);
    return t(key).replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (token, name) => {
      if (!Object.hasOwn(parameters, name)) return token;
      const value = parameters[name];
      if (typeof value === "number" && Number.isFinite(value)) return new Intl.NumberFormat(language).format(value);
      return String(value ?? "");
    });
  }
  function updateMessage(node, binding) {
    setText(node, formatMessage(binding.key, binding.parameters));
    labelRuntimeLanguage(node, messageLanguage(binding.key));
  }
  function setMessageText(node, key, parameters = {}) {
    const binding = {key, parameters: {...parameters}};
    messageBindings.set(node, binding);
    node.removeAttribute("data-i18n");
    node.removeAttribute("data-i18n-value");
    node.removeAttribute("data-i18n-all");
    node.setAttribute("data-i18n-message", key);
    updateMessage(node, binding);
  }

  const ready = fetch(catalogueUrl.href)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      const sections = data.sections || [];
      locales = Object.fromEntries(order.map((code) => {
        const strings = Object.fromEntries(sections.flatMap((section) =>
          (section.keys || []).map((key, index) => [key, section.values?.[code]?.[index] || section.values?.en?.[index]])
        ));
        return [code, { name: data.localeNames?.[code] || localeNames[code], strings }];
      }));
      categoryNames = data.categoryNames || {};
      contentUrls = data.contentCatalogues || {};
      phrases = new Map();
      for (const section of sections) (section.keys || []).forEach((key, index) => {
        const source = section.values?.en?.[index];
        if (source) phrases.set(normalized(source), Object.fromEntries(order.map(code => [code, locales[code].strings[key]])));
      });
      for (const [source, translations] of Object.entries(data.textTranslations || {})) {
        phrases.set(normalized(source), {en: source, ...translations});
      }
      catalogueLoaded = true;
    })
    .catch((error) => console.warn("Interface translation catalogue could not be loaded", error));

  function transliterateText(node, explicit) {
    const engine = window.abpTransliterate;
    const original = originalText.get(node) || explicit || node.textContent.trim();
    originalText.set(node, original);
    const translated = current !== "en" && phraseFor(original);
    if (translated) {
      setText(node, translated);
      node.lang = current;
      node.title = `${t("original")}: ${original}`;
      return;
    }
    if (!engine || current === "en" || !engine.languages.has(current)) {
      setText(node, original);
      node.removeAttribute("lang");
      node.removeAttribute("title");
      return;
    }
    setText(node, engine.transliterate(original, current));
    node.lang = current;
    node.title = `${t("original")}: ${original}`;
  }

  function translateWorkTitles(root = document) {
    const engine = window.abpTransliterate;
    root.querySelectorAll(".abp-work-title").forEach((node) => {
      const original = originalText.get(node) || node.textContent.trim();
      originalText.set(node, original);
      const anchor = node.closest("a");
      let source = anchor && anchor.querySelector(".abp-work-original");
      if (!engine || current === "en" || !engine.languages.has(current)) {
        setText(node, original);
        node.removeAttribute("lang");
        if (source) source.remove();
        return;
      }
      const converted = engine.transliterate(original, current);
      setText(node, converted);
      node.lang = current;
      if (!anchor || converted === original) {
        if (source) source.remove();
        return;
      }
      if (!source) {
        source = document.createElement("small");
        source.className = "abp-work-original";
        source.lang = "en";
        anchor.appendChild(source);
      }
      setText(source, `${t("original")}: ${original}`);
    });
  }

  function translate(root = document) {
    root.querySelectorAll(".md-nav__link").forEach((node) => {
      const key = chromeLabels.get(node.textContent.trim());
      if (key) node.setAttribute("data-i18n", key);
    });
    root.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      const value = t(key);
      if (value) {
        setText(node, value);
        labelKeyLanguage(node, key);
      }
    });
    root.querySelectorAll("[data-i18n-aria]").forEach((node) => {
      const key = node.getAttribute("data-i18n-aria");
      node.setAttribute("aria-label", t(key));
      if (!node.textContent.trim()) labelKeyLanguage(node, key);
    });
    root.querySelectorAll("[data-i18n-title]").forEach((node) => node.setAttribute("title", t(node.getAttribute("data-i18n-title"))));
    root.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      const key = node.getAttribute("data-i18n-placeholder");
      node.setAttribute("placeholder", t(key));
      if (!node.textContent.trim() && !node.hasAttribute("aria-label")) labelKeyLanguage(node, key);
    });
    root.querySelectorAll("[data-i18n-label]").forEach((node) => node.setAttribute("data-label", t(node.getAttribute("data-i18n-label"))));
    root.querySelectorAll("[data-i18n-value]").forEach((node) => {
      const key = node.getAttribute("data-i18n-value");
      setText(node, t(key));
      labelKeyLanguage(node, key);
    });
    root.querySelectorAll("[data-i18n-all]").forEach((node) => {
      const key = node.getAttribute("data-i18n-all");
      setText(node, `${t("all")} ${t(key)}`);
      labelKeyLanguage(node, key);
    });
    root.querySelectorAll("[data-category-name]").forEach((node) => {
      const number = Number(node.getAttribute("data-category-name"));
      const translated = categoryNames[current]?.[number - 1];
      if (translated) {
        const original = originalText.get(node) || node.textContent.trim();
        originalText.set(node, original);
        setText(node, translated);
        node.lang = current;
        node.title = current === "en" ? "" : `${t("original")}: ${original}`;
      } else transliterateText(node);
    });
    // Find's category options use canonical numeric values. Localize only
    // the displayed label, retaining exact authored English on restoration.
    root.querySelectorAll('#abp-cat option[value]:not([value=""])').forEach((node) => {
      const number = Number(node.value);
      const original = originalText.get(node) || node.textContent;
      originalText.set(node, original);
      const translated = current !== "en" && categoryNames[current]?.[number - 1];
      setText(node, translated ? `${number}. ${translated}` : original);
      labelRuntimeLanguage(node, translated ? current : "en");
    });
    root.querySelectorAll("[data-transliterate-ui]").forEach((node) => transliterateText(node));
    translateWorkTitles(root);
    translatePlainText(root);
    root.querySelectorAll("[data-i18n-message]").forEach(node => {
      const binding = messageBindings.get(node);
      if (binding) updateMessage(node, binding);
    });
  }

  function applyLanguage(code) {
    current = order.includes(code) ? code : "en";
    store.set(current);
    document.documentElement.lang = current;
    document.documentElement.dir = "ltr";
    translate();
    document.querySelectorAll(".abp-language-btn").forEach((button) => {
      button.querySelector("span").textContent = locales[current].name;
      button.setAttribute("aria-label", `${t("language")}: ${locales[current].name}`);
      button.title = `${t("language")}: ${locales[current].name}`;
    });
    document.dispatchEvent(new CustomEvent("abp-languagechange", { detail: { language: current } }));
    const requested = current;
    languageReady = loadContent(requested).then(() => {
      if (current === requested) {
        translate();
        document.dispatchEvent(new CustomEvent("abp-languagecontentready", {detail: {language: requested}}));
      }
    });
    return languageReady;
  }

  function openPicker() {
    if (document.querySelector(".abp-language-dialog")) return;
    const dialog = document.createElement("dialog");
    dialog.className = "abp-language-dialog";
    dialog.setAttribute("aria-labelledby", "abp-language-title");
    dialog.innerHTML =
      `<div class="abp-language-dialog__head"><h2 id="abp-language-title">${htmlText(t("language"))}</h2>` +
      `<button type="button" class="abp-language-dialog__close" aria-label="${htmlText(t("close"))}">×</button></div>` +
      `<p class="abp-language-dialog__note">${htmlText(t("localTranslationScope"))}</p>` +
      '<div class="abp-language-grid">' + order.map((code) =>
        `<button type="button" lang="${code}" dir="ltr" data-lang="${code}"${code === current ? ' aria-current="true"' : ""}>` +
        `<span>${htmlText(locales[code].name)}</span></button>`
      ).join("") + "</div>" +
      `<p class="abp-language-dialog__note">${htmlText(t("titleTransliterationNote"))}</p>` +
      '<p class="abp-language-dialog__note" data-local-prose-status role="status" aria-live="polite" translate="no" hidden></p>';
    document.body.appendChild(dialog);
    const packStatus = dialog.querySelector("[data-local-prose-status]");
    const reportPack = () => {
      if (!dialog.isConnected) return;
      packStatus.hidden = current === "en";
      packStatus.lang = current;
      if (current === "en") { packStatus.textContent = ""; return; }
      const loaded = contentCache.get(current);
      packStatus.textContent = loaded
        ? t("localPackCount") + " " + loaded.size.toLocaleString(current)
        : contentLoads.has(current) ? t("loading") : t("localPackUnavailable");
    };
    reportPack();
    languageReady.then(reportPack);
    const close = () => { dialog.close(); dialog.remove(); };
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
    dialog.querySelector(".abp-language-dialog__close").addEventListener("click", close);
    dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
    dialog.querySelectorAll("[data-lang]").forEach((button) => button.addEventListener("click", () => {
      applyLanguage(button.dataset.lang);
      close();
    }));
    dialog.showModal ? dialog.showModal() : dialog.setAttribute("open", "");
  }

  function addPicker() {
    const header = document.querySelector(".md-header__inner");
    if (!header || document.querySelector(".abp-language-btn")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "abp-language-btn md-header__button";
    button.disabled = !catalogueLoaded;
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.9 15.1 10.4 8.6H8.6l-3.5 9h1.8l.8-2.2h3.6l.8 2.2h1.8l-1-2.5ZM8.3 13.8l1.2-3.3 1.2 3.3H8.3ZM20 4h-6V2h-2v2H6v2h9.9c-.5 1.5-1.4 3-2.5 4.2-.8-.9-1.5-2-2-3.2h-2c.6 1.7 1.5 3.2 2.7 4.5l-2 1.9.7 1.8 2.6-2.4c1.4 1.2 3 2.2 4.8 2.8l.6-1.8c-1.5-.5-2.9-1.3-4.1-2.3C17.2 9.9 18.3 8 18.8 6H20V4Z"/></svg><span></span>';
    button.setAttribute("aria-label", FALLBACK.language);
    button.querySelector("span").textContent = localeNames[current];
    button.addEventListener("click", openPicker);
    const search = header.querySelector(".md-search") || header.lastElementChild;
    header.insertBefore(button, search);
  }

  // Translate components inserted after initial load (search, dialogs, lazy tools).
  // Text-only updates also matter. Idempotent writes prevent observer loops.
  let dynamicTranslationQueued = false;
  const dynamicTranslationObserver = new MutationObserver((records) => {
    if (current === "en") return;
    const hasNewElements = records.some((record) => record.type === "characterData" || record.addedNodes.length);
    if (!hasNewElements || dynamicTranslationQueued) return;
    dynamicTranslationQueued = true;
    requestAnimationFrame(() => {
      dynamicTranslationQueued = false;
      translate();
    });
  });
  function observeDynamicTranslations() {
    if (document.body) dynamicTranslationObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
  }

  async function initPage() {
    addPicker();
    observeDynamicTranslations();
    await ready;
    document.querySelectorAll(".abp-language-btn").forEach(button => { button.disabled = !catalogueLoaded; });
    if (catalogueLoaded) applyLanguage(current);
    else {
      current = "en";
      document.documentElement.lang = "en";
      document.querySelectorAll(".abp-language-btn").forEach(button => {
        button.title = "Language catalogue unavailable. Please reload.";
        button.setAttribute("aria-label", button.title);
      });
    }
  }

  window.abpI18n = { t, formatMessage, setMessageText, messageLanguage, translate, applyLanguage, ready, get language() { return current; }, get languageReady() { return languageReady; }, get locales() { return locales; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPage);
  else initPage();
  if (window.document$ && typeof window.document$.subscribe === "function") window.document$.subscribe(initPage);
})();
