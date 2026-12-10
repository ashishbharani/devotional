/* Direct, build-verified catalogue routes. No model, network calls, or ranking changes. */
(function () {
  "use strict";

  function init() {
    const panel = document.querySelector("[data-ask-library]");
    if (!panel || panel.dataset.ready) return;
    let index;
    try { index = JSON.parse(panel.dataset.askLibrary); } catch (_) { return; }
    panel.dataset.ready = "1";
    const form = panel.querySelector("form");
    const input = form.querySelector("input");
    const status = panel.querySelector("[data-ask-status]");
    const actions = panel.querySelector("[data-ask-actions]");
    const reset = () => {
      actions.replaceChildren();
      actions.hidden = true;
      status.textContent = "";
    };

    function add(label, url) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.textContent = label;
      link.href = url;
      item.append(link);
      actions.append(item);
      actions.hidden = false;
    }

    function fallback(query, language = "") {
      const url = new URL(form.action);
      url.searchParams.set("w", query);
      if (language) url.searchParams.set("language", language);
      add("Search the full catalogue", url.href);
    }

    form.addEventListener("submit", event => {
      event.preventDefault();
      reset();
      const phrase = input.value.normalize("NFKC").trim().replace(/[?!]+$/, "").trim()
        .replace(/^(?:please\s+)?(?:(?:take|bring)\s+me\s+to|(?:show|find|give)\s+(?:me\s+)?|open|read|(?:listen|hear)(?:\s+to)?)\s+/i, "")
        .replace(/\s+/g, " ").trim();
      const languageMatch = phrase.match(/\s+in\s+(hindi|english|sanskrit|awadhi|marathi|gujarati|tamil|telugu|bengali)$/i);
      const query = languageMatch ? phrase.slice(0, -languageMatch[0].length) : phrase;
      const language = languageMatch ? languageMatch[1][0].toUpperCase() + languageMatch[1].slice(1).toLowerCase() : "";
      const normalized = query.toLowerCase()
        .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
        .replace(/^(?:भगवद्?\s*)?गीता(?=$|\s)/, "gita")
        .replace(/^हनुमान\s+चालीसा$/, "hanuman chalisa");
      const verse = normalized.match(/^(?:bhagavad[ -]+)?g[iī]t[aā]\s+([1-9]\d?)\s*[:.]\s*([1-9]\d?)\.?$/);
      const ref = verse && verse[1] + "." + verse[2];
      const path = verse && Object.hasOwn(index.verses, verse[1]) && Object.entries(index.verses[verse[1]])
        .find(([, numbers]) => numbers.includes(verse[2]))?.[0];
      if (path && (!language || language === "Sanskrit")) {
        status.textContent = "Exact Reader passage found. This link opens the original Sanskrit.";
        add("Read Bhagavad Gita " + ref, path + "#gita-" + verse[1] + "-" + verse[2]);
        return;
      }
      const book = index.books.find(([title]) => title.toLowerCase() === normalized
        || (normalized === "gita" && title === "Bhagavad Gita"));
      if (book && !language) {
        status.textContent = "Exact title found in the original-language Reader.";
        add("Read " + book[0] + " here", book[1]);
        return;
      }
      const work = index.works.find(([title]) => title.toLowerCase() === normalized);
      if (work && (!language || language === work[1] || language === "Hindi")) {
        status.textContent = "Catalogue match: " + work[0] + " (original " + work[1] + ")."
          + (language === "Hindi" && work[1] !== "Hindi" ? " No Hindi translation is verified here." : "")
          + " Recording search opens YouTube; it is not a verified recording.";
        add("View catalogue reference", work[2]);
        add("Find recordings on YouTube", work[3]);
        if (work[4]) add("Work overview", work[4]);
        return;
      }
      status.textContent = "No verified shortcut for this request. You can try the full catalogue instead.";
      fallback(query || input.value.trim(), language);
    });
    input.addEventListener("input", reset);
    const examples = panel.querySelector("[data-ask-examples]");
    if (examples) {
      examples.hidden = false;
      for (const button of examples.querySelectorAll("[data-ask-example]")) {
        button.addEventListener("click", () => {
          input.value = button.dataset.askExample;
          form.requestSubmit();
        });
      }
    }
  }
  if (typeof document$ !== "undefined") document$.subscribe(init);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
