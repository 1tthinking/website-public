(() => {
  "use strict";
  const one = (selector) => document.querySelector(selector);
  const root = document.documentElement;
  const modeButton = one("#theme-button");
  function setTheme(dark) {
    root.dataset.theme = dark ? "dark" : "light";
    modeButton.setAttribute("aria-pressed", String(dark));
    modeButton.title = dark ? "Use light mode" : "Use dark mode";
  }
  setTheme(root.dataset.theme === "dark");
  modeButton.addEventListener("click", () => {
    setTheme(root.dataset.theme !== "dark");
    try { localStorage.setItem("qipeng-iris-theme", root.dataset.theme); } catch {}
  });

  const nav = one("#navigation");
  const menu = one(".mobile-menu");
  function toggleMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("open", open);
  }
  menu.addEventListener("click", () => toggleMenu(!nav.classList.contains("open")));
  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target)) toggleMenu(false);
  });
  for (const copy of document.querySelectorAll("[data-copy]")) {
    const entry = copy.closest(".email-entry");
    const notice = entry.querySelector('[role="status"]');
    const address = entry.querySelector(".email-address");
    let reset;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        copy.firstElementChild.hidden = true;
        copy.lastElementChild.hidden = false;
        notice.textContent = "Email copied";
        clearTimeout(reset);
        reset = setTimeout(() => {
          copy.firstElementChild.hidden = false;
          copy.lastElementChild.hidden = true;
          notice.textContent = "";
        }, 1800);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(address);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        notice.textContent = "Email selected. Use Copy to copy the address.";
      }
    });
  }

  // Search punctuation and accents consistently across global and local filters.
  const normalize = text => text.toLowerCase().normalize("NFKD")
    .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const words = text => normalize(text).split(" ").filter(Boolean);
  const matches = (text, terms) => terms.every(term => text.includes(term));
  const query = one("#paper-query");
  const year = one("#paper-year");
  if (query) {
    const groups = [...document.querySelectorAll(".paper-group")];
    const papers = [...document.querySelectorAll(".paper")].map(el => ({
      el,
      year: el.closest(".paper-group").dataset.year,
      haystack: normalize(el.textContent + " " + el.closest(".paper-group").dataset.year)
    }));
    function filter() {
      const terms = words(query.value);
      let count = 0;
      for (const p of papers) {
        const show = (!year.value || year.value === p.year) && matches(p.haystack, terms);
        p.el.hidden = !show;
        if (show) count++;
      }
      for (const group of groups) group.hidden = !group.querySelector(".paper:not([hidden])");
      one("#paper-count").textContent = count + (count === 1 ? " result" : " results");
      one("#no-papers").hidden = count > 0;
    }
    const clearFilters = () => { query.value = ""; year.value = ""; filter(); };
    query.addEventListener("input", filter);
    year.addEventListener("change", filter);
    one("#reset-papers").addEventListener("click", () => { clearFilters(); query.focus(); });
    function revealPaper() {
      const target = document.getElementById(location.hash.slice(1));
      if (!target?.matches(".paper")) return;
      if (target.hidden) clearFilters();
      target.scrollIntoView({block: "start"});
    }
    window.addEventListener("hashchange", revealPaper);
    window.addEventListener("pageshow", () => { filter(); if (location.hash) revealPaper(); });
    window.addEventListener("paper-link", clearFilters);
  }

  const dialog = one("#site-search");
  const input = one("#site-query");
  const results = one("#site-results");
  const status = one("#result-count");
  let index;
  function message(text) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    results.replaceChildren(paragraph);
    status.textContent = text;
  }
  function showResults() {
    if (!index) return;
    const terms = words(input.value);
    const found = terms.length
      ? index.filter(row => matches(row.text, terms))
      : index.filter(row => row.type === "Page");
    if (!found.length) return message("No matches. Try a title, coauthor, venue, or course code.");
    results.replaceChildren();
    results.scrollTop = 0;
    status.textContent = found.length + " results";
    for (const {label, type, href} of found) {
      const a = document.createElement("a");
      a.href = href;
      const title = document.createElement("span");
      const tag = document.createElement("small");
      title.textContent = label;
      tag.textContent = type;
      a.append(title, tag);
      results.append(a);
    }
  }
  async function openSearch() {
    if (dialog.open) return input.focus();
    toggleMenu(false);
    dialog.showModal();
    input.value = "";
    input.focus();
    if (!index) {
      message("Loading…");
      try {
        const embedded = one("#offline-index");
        let rows;
        if (embedded) {
          rows = JSON.parse(embedded.textContent);
        } else {
          const response = await fetch(dialog.dataset.index);
          if (!response.ok) throw new Error("Search index unavailable");
          rows = await response.json();
        }
        index = rows.map(([label,type,href,extra]) =>
          ({label,type,href,text:normalize([label,type,extra].join(" "))}));
      } catch {
        return message("Search is unavailable. Close this window and use the main navigation.");
      }
    }
    showResults();
  }
  one("#open-search").addEventListener("click", openSearch);
  one("#close-search").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      if (query) window.dispatchEvent(new Event("paper-link"));
      dialog.close();
    } else if (event.target === dialog) dialog.close();
  });
  input.addEventListener("input", showResults);
  dialog.addEventListener("keydown", (event) => {
    const links = [...results.querySelectorAll("a")];
    if (!links.length) return;
    if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      links[0].click();
    }
    if (["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const i = links.indexOf(document.activeElement);
      const next = i + (event.key === "ArrowDown" ? 1 : -1);
      (links[next] || input).focus();
    }
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
    }
    if (event.key === "Escape" && !dialog.open) {
      if (nav.classList.contains("open")) { toggleMenu(false); menu.focus(); }
    }
  });
})();
