/* Local Sacred Reader catalogue discovery. No network data or stored query state. */
(() => {
  "use strict";
  const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  // The Reader's metadata comes from the same pinned edition and coverage inventory
  // used by the visible cards. No new fetch, browser storage or inferred translation.
  const languages = {sa:"Sanskrit", awa:"Awadhi (including mixed texts)", ta:"Tamil",
    mr:"Marathi", as:"Assamese", ml:"Malayalam", en:"English", hi:"Hindi", gu:"Gujarati",
    bn:"Bengali", pa:"Punjabi", te:"Telugu", kn:"Kannada"};
  function initReader() {
    document.querySelectorAll("[data-reader-catalogue-filter]").forEach(form => {
      if (form.dataset.ready) return;
      const grid = form.nextElementSibling;
      if (!grid?.hasAttribute("data-reader-catalogue")) return;
      const cards = [...grid.querySelectorAll("[data-reader-edition]")].map(card => ({
        card, title: normalize(card.dataset.readerEditionTitle + " " + card.dataset.readerEdition),
        language: card.dataset.readerHostedLanguage,
        translations: card.dataset.readerReviewedLanguages?.split(" ").filter(Boolean) || [],
        recording: card.querySelector("[data-reader-authentic-status]")?.dataset.readerAuthenticStatus
      }));
      if (!cards.length || cards.some(row => !row.language || !row.recording)) return;
      const input = form.querySelector("#reader-catalogue-query"),
        language = form.querySelector("[data-reader-catalogue-language]"),
        translation = form.querySelector("[data-reader-catalogue-translation]"),
        recording = form.querySelector("[data-reader-catalogue-recording]"),
        summary = form.querySelector("[data-reader-catalogue-filter-summary]"),
        status = form.querySelector("[data-reader-catalogue-status]");
      const fill = (select, codes, prefix = "") => [...new Set(codes)]
        .map(code => ({code, label: languages[code] || code}))
        .sort((a,b) => a.label.localeCompare(b.label))
        .forEach(({code,label}) => select.add(new Option(prefix + label, code)));
      fill(language, cards.map(row => row.language));
      fill(translation, cards.flatMap(row => row.translations), "At least one in ");
      const render = () => {
        const terms = normalize(input.value).split(/\s+/).filter(Boolean);
        let count = 0;
        for (const row of cards) {
          row.card.hidden = !terms.every(term => row.title.includes(term))
            || !!language.value && row.language !== language.value
            || !!translation.value && (translation.value === "some" ? !row.translations.length : !row.translations.includes(translation.value))
            || !!recording.value && row.recording !== recording.value;
          if (!row.card.hidden) count++;
        }
        const active = [language,translation,recording].filter(control => control.value).length;
        summary.textContent = "Language, translations and recordings" + (active ? " · " + active + " active" : "");
        status.textContent = count + " of " + cards.length + " hosted editions shown."
          + (!count ? " No matching editions. Try a shorter title or clear the filters." : "");
      };
      input.addEventListener("input", render);
      [language,translation,recording].forEach(control => control.addEventListener("change", render));
      form.addEventListener("submit", event => event.preventDefault());
      form.querySelector("[data-reader-catalogue-clear]").addEventListener("click", () => {
        input.value = language.value = translation.value = recording.value = "";
        render(); input.focus();
      });
      form.dataset.ready = "true";
      form.hidden = false;
      render();
    });
  }
  window.document$?.subscribe?.(initReader);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initReader, {once:true});
  else initReader();
})();
