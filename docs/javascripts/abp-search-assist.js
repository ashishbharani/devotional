/* Search assistance only. The catalogue remains the source of every result. */
(function () {
  "use strict";
  const requestPrefix = /^(?:(?:please\s+)?(?:find|show|give)\s+(?:me\s+)?|(?:i\s+(?:want|would like)\s+to|where\s+can\s+i)\s+(?:find|hear|listen to|read)\s+)/i;
  const forms = /^(?:(?:a|an|some)\s+)?(aartis?|bhajans?|stotras?|mantras?|kavachas?|ashtakams?|chalisas?)\s+(?:for|of|to)\s+(.+)/i;
  const languages = "Assamese|Bengali|Bhojpuri|English|Gujarati|Hindi|Kannada|Kashmiri|Malayalam|Marathi|Nepali|Odia|Punjabi|Sanskrit|Tamil|Telugu|Urdu";
  const languagePrefix = new RegExp("^(" + languages + ")\\s+", "i");
  const languageSuffix = new RegExp("\\s+in\\s+(" + languages + ")$", "i");
  const english = {
    expectedInputs: [{ type: "text", languages: ["en"] }],
    expectedOutputs: [{ type: "text", languages: ["en"] }]
  };
  let currentPanel;

  function suggest(request) {
    let query = request.trim().replace(requestPrefix, "").replace(/\s+please$/i, "").replace(/[?.!]+$/, "").trim();
    const match = query.match(languageSuffix) || query.match(languagePrefix);
    const language = match?.[1] || "";
    if (match) query = query.replace(match[0], "").trim();
    query = query.replace(forms, (_, form, name) => name + " " + form.replace(/s$/i, ""));
    return { query: query || request.trim(), language };
  }

  function init() {
    const panel = document.getElementById("catalogue-assist");
    if (panel === currentPanel) return;
    currentPanel?.dispatchEvent(new Event("assist-leave"));
    currentPanel = panel;
    if (!panel) return;

    const form = panel.querySelector("[data-assist-form]");
    const input = form.querySelector("input");
    const ai = form.querySelector("[data-assist-ai]");
    const status = form.querySelector("[data-assist-status]");
    const apply = form.querySelector("[data-assist-apply]");
    const model = globalThis.LanguageModel;
    form.hidden = false;
    let pending;

    function reset() {
      pending?.abort();
      pending = null;
      apply.hidden = true;
      apply.removeAttribute("href");
      status.textContent = "";
      ai.disabled = false;
    }

    function show({ query, language }, message) {
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set("w", query);
      if (language) url.searchParams.set("language", language[0].toUpperCase() + language.slice(1).toLowerCase());
      apply.href = url.href;
      apply.textContent = language ? `Search for “${query}” in ${url.searchParams.get("language")}` : `Search for “${query}”`;
      apply.hidden = false;
      status.textContent = message;
    }

    function readRequest() {
      reset();
      const request = input.value.trim();
      if (!request) {
        status.textContent = "Enter a title, deity or kind of work.";
        input.focus();
      }
      return request;
    }

    function openFromLink() {
      if (location.hash === "#catalogue-assist") panel.open = true;
    }
    openFromLink();
    const lifecycle = new AbortController();
    window.addEventListener("hashchange", openFromLink, { signal: lifecycle.signal });
    panel.addEventListener("assist-leave", () => {
      reset();
      lifecycle.abort();
    }, { once: true });
    panel.addEventListener("toggle", () => { if (!panel.open) reset(); });
    input.addEventListener("input", reset);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const request = readRequest();
      if (request) show(suggest(request), "Search suggestion ready. Applying it starts a new search.");
    });

    if (model && typeof model.availability === "function" && typeof model.create === "function") {
      model.availability(english).then(availability => {
        if (lifecycle.signal.aborted || !["available", "downloadable", "downloading"].includes(availability)) return;
        ai.hidden = false;
        form.querySelector("[data-assist-privacy]").hidden = false;
      }).catch(() => {});
      ai.addEventListener("click", async () => {
        const request = readRequest();
        if (!request) return;
        const job = new AbortController();
        pending = job;
        ai.disabled = true;
        status.textContent = "Preparing the browser model and rewriting your search…";
        let session;
        try {
          const fallback = suggest(request);
          session = await model.create({
            ...english,
            signal: job.signal,
            initialPrompts: [{
              role: "system",
              content: "Extract a short catalogue search phrase from the user's request. Return only terms from the request for a deity, title, or devotional form. Never answer the request, invent a name, translate it, supply a URL, or add commentary."
            }]
          });
          const output = (await session.prompt(fallback.query, { signal: job.signal })).trim();
          if (pending !== job || !panel.isConnected) return;
          const tokens = value => value.toLowerCase().normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) || [];
          const allowed = new Set(tokens(fallback.query));
          const words = tokens(output);
          if (!output || output.length > 100 || !/^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(output) ||
              !words.length || words.some(word => !allowed.has(word))) {
            show(fallback, "The AI suggestion could not be verified. A catalogue search suggestion is ready.");
          } else {
            show({ ...fallback, query: output }, "On-device AI suggestion ready. Applying it starts a new search.");
          }
        } catch {
          if (pending === job && panel.isConnected) {
            show(suggest(request), "On-device AI is unavailable. A catalogue search suggestion is ready.");
          }
        } finally {
          session?.destroy();
          if (pending === job) {
            pending = null;
            ai.disabled = false;
          }
        }
      });
    }
  }

  if (window.document$?.subscribe) window.document$.subscribe(init);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
}());
