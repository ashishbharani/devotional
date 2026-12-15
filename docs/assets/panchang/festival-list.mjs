const KEY = "dhc-panchang-festival-list-v1";
const MAX = 40;
const validName = value => typeof value === "string" && value.length <= 160 && Boolean(value.trim())
  && !/[\u0000-\u001f\u007f]/u.test(value);

export function festivalList(storage) {
  let names = [];
  let available = Boolean(storage);
  try {
    const read = JSON.parse(storage?.getItem(KEY) || "[]");
    if (Array.isArray(read)) names = [...new Set(read.filter(validName))].slice(0, MAX);
  } catch { available = false; }
  return {
    names: () => [...names],
    has: name => names.includes(name),
    toggle(name) {
      if (!validName(name) || (!names.includes(name) && names.length >= MAX)) return {changed:false, saved:available};
      const next = names.includes(name) ? names.filter(value => value !== name) : [...names, name];
      return this.replace(next);
    },
    replace(next) {
      if (!Array.isArray(next) || next.length > MAX || !next.every(validName)) return {changed:false,saved:available};
      names = [...new Set(next)];
      try { storage?.setItem(KEY, JSON.stringify(names)); } catch { available = false; }
      return {changed:true, saved:available};
    },
  };
}

export function connectFestivalList(list, rows, buttons, state) {
  const details = document.createElement("details");
  details.className = "abp-panchang__festival-shelf";
  const summary = document.createElement("summary");
  summary.textContent = "My Festival List";
  const help = document.createElement("p");
  help.textContent = "Follow an observance to find it again. Your list stays on this device. It does not send reminders.";
  const label = document.createElement("label");
  const filter = document.createElement("input");
  filter.type = "checkbox";
  filter.checked = state.filtered;
  label.append(filter, " Only show followed observances");
  const status = document.createElement("p");
  status.setAttribute("role","status");
  const saved = document.createElement("ul");
  const noMatch = document.createElement("li");
  noMatch.textContent = "No followed observances are listed for this date.";
  list.append(noMatch);
  function render() {
    const names = state.store.names();
    for (const [name,row] of rows) row.hidden = state.filtered && !state.store.has(name);
    for (const [name, button] of buttons) button.setAttribute("aria-pressed", String(state.store.has(name)));
    noMatch.hidden = !state.filtered || [...rows.keys()].some(name => state.store.has(name));
    saved.replaceChildren(...names.map(name => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "abp-btn";
      button.textContent = "Remove";
      button.setAttribute("aria-label", `Remove ${name} from My Festival List`);
      item.append(name, " ", button);
      button.addEventListener("click", () => { update(name); filter.focus(); });
      return item;
    }));
  }
  function update(name) {
    const result = state.store.toggle(name);
    status.textContent = !result.changed ? "Your list can hold up to 40 observances."
      : result.saved ? (state.store.has(name) ? "Observance followed." : "Observance removed.")
      : "Browser storage is unavailable. This list will reset when you reload.";
    render();
  }
  for (const [name, button] of buttons) button.addEventListener("click", () => {
    update(name);
    if (button.closest("li")?.hidden) { details.open = true; filter.focus(); }
  });
  filter.addEventListener("change", () => { state.filtered = filter.checked; render(); });
  details.append(summary, help, label, status, saved);
  list.before(details);
  render();
  return details;
}
