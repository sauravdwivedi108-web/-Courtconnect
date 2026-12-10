/* ============================================================
   CourtConnect — Draft Library (2000+ legal drafts)
   Filter via topic dropdown + search + sort → open/ edit / copy / download.
   Data: assets/drafts/<slug>.json (lazy-loaded) + catalog JS.
   ============================================================ */
"use strict";

(function () {
  if (typeof window.DRAFTS_CATALOG === "undefined") return;
  const catalog = window.DRAFTS_CATALOG;

  const state = { slug: "", law: "", drafts: [], query: "", sort: "az" };
  const lawOf = (slug) => (typeof TOPIC_LAW !== "undefined" && TOPIC_LAW[slug]) || "general";

  const $ = (id) => document.getElementById(id);
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  /* ---------- populate law + topic dropdowns ---------- */
  function topicsForLaw() {
    return state.law ? catalog.filter((c) => lawOf(c.slug) === state.law) : catalog;
  }
  function fillTopics() {
    const sel = $("libTopic");
    if (!sel) return;
    const list = topicsForLaw();
    const total = list.reduce((n, c) => n + c.count, 0);
    sel.innerHTML =
      '<option value="">' + (state.law ? "All topics in this law" : "All topics") + ' (' + list.length + ' · ' + total + ' drafts)</option>' +
      list.map((c) => `<option value="${c.slug}">${escapeHtml(c.title)} (${c.count})</option>`).join("");
  }
  function initTopicSelect() {
    const law = $("libLaw");
    if (law && typeof LAW_CATEGORIES !== "undefined") {
      law.innerHTML = '<option value="">All laws</option>' + LAW_CATEGORIES
        .filter((l) => catalog.some((c) => lawOf(c.slug) === l.id))
        .map((l) => `<option value="${l.id}">${escapeHtml(l.label)}</option>`).join("");
      law.addEventListener("change", () => {
        state.law = law.value;
        fillTopics();
        const topics = topicsForLaw();
        setCategory(topics.length === 1 ? topics[0].slug : "");
        if (topics.length === 1) $("libTopic").value = topics[0].slug;
      });
    }
    fillTopics();
    const sel = $("libTopic");
    if (sel) sel.addEventListener("change", () => setCategory(sel.value));
  }

  /* ---------- category selection ---------- */
  async function setCategory(slug) {
    state.slug = slug;
    state.query = "";
    const search = $("libSearch");
    if (search) search.value = "";

    const status = $("libStatus");
    if (!slug) {
      state.drafts = [];
      if (status) status.textContent = "Choose a topic above to browse its drafts.";
      $("libCount").textContent = "";
      renderGrid();
      return;
    }
    if (status) status.textContent = "Loading…";
    try {
      const res = await fetch("assets/drafts/" + slug + ".json");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.drafts = (data.drafts || []).concat(customForTopic(slug));
      if (status) status.textContent = "";
      updateCount();
      renderGrid();
    } catch (err) {
      if (status) status.textContent = "Could not load this topic (" + err.message + ").";
    }
  }

  /* admin-uploaded drafts filed under this library topic */
  function customForTopic(slug) {
    if (!window.CCStore) return [];
    return window.CCStore.getTemplates()
      .filter((t) => t.topic === slug)
      .map((t) => ({ title: t.title + " (uploaded)", file: "", text: t.content || "", custom: true }));
  }

  /* ---------- filter + sort ---------- */
  function visibleDrafts() {
    const q = state.query.toLowerCase();
    let list = state.drafts;
    if (q) {
      list = list.filter((d) => d.title.toLowerCase().includes(q));
    }
    const sorted = list.slice();
    if (state.sort === "az") sorted.sort((a, b) => a.title.localeCompare(b.title));
    else sorted.sort((a, b) => b.title.localeCompare(a.title));
    return sorted;
  }

  function updateCount() {
    const count = $("libCount");
    if (!count) return;
    const total = state.slug ? state.drafts.length : catalog.reduce((n, c) => n + c.count, 0);
    count.textContent = state.slug + " — " + visibleDrafts().length + " / " + total + " drafts";
  }

  function renderGrid() {
    const grid = $("draftGrid");
    if (!grid) return;
    const list = visibleDrafts();
    state.visible = list;
    if (!list.length) {
      grid.innerHTML = '<p class="disclaimer" style="grid-column:1/-1">No drafts match.</p>';
      return;
    }
    grid.innerHTML = list.map((d, i) => `
      <button type="button" class="draft-card" data-i="${i}" style="cursor:pointer">
        <span class="draft-title">${escapeHtml(d.title)}</span>
        <span class="draft-meta">${d.custom ? "Uploaded by admin" : escapeHtml(d.file.split("/").pop())}</span>
      </button>`).join("");
    state.visible = list;
  }

  /* ---------- viewer modal ---------- */
  function openViewer(draft) {
    const modal = $("draftModal");
    if (!modal) return;
    $("dmTitle").textContent = draft.title;
    $("dmMeta").textContent = (state.slug ? (catalog.find(c => c.slug === state.slug) || {}).title : "Library") + " · " + draft.file;
    const ta = $("dmText");
    ta.value = draft.text || "";
    const dl = $("dmDownload");
    dl.hidden = !draft.file;
    if (draft.file) {
      dl.href = "drafts-library/" + draft.file;
      dl.setAttribute("download", draft.file.split("/").pop());
    }
    state.current = draft;
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeViewer() {
    const modal = $("draftModal");
    if (!modal) return;
    modal.classList.remove("open");
    document.body.style.overflow = "";
  }

  function copyViewer() {
    const ta = $("dmText");
    if (!ta) return;
    const text = ta.value;
    const done = () => {
      const btn = $("dmCopy");
      const old = btn.textContent;
      btn.textContent = "✓ Copied";
      setTimeout(() => { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(done);
    } else {
      ta.select();
      try { document.execCommand("copy"); } catch (e) { /* noop */ }
      done();
    }
  }

  /* ---------- init ---------- */
  function init() {
    initTopicSelect();

    const grid = $("draftGrid");
    if (grid) {
      /* one listener; reads the currently rendered list */
      grid.addEventListener("click", (e) => {
        const card = e.target.closest(".draft-card");
        if (!card || !state.visible) return;
        openViewer(state.visible[Number(card.dataset.i)]);
      });
    }

    const search = $("libSearch");
    if (search) {
      search.addEventListener("input", () => {
        state.query = search.value.trim();
        updateCount();
        renderGrid();
      });
    }

    const sort = $("libSort");
    if (sort) {
      sort.addEventListener("change", () => {
        state.sort = sort.value;
        renderGrid();
        updateCount();
      });
    }

    const modal = $("draftModal");
    if (modal) {
      $("dmClose").addEventListener("click", closeViewer);
      $("dmClose2").addEventListener("click", closeViewer);
      $("dmCopy").addEventListener("click", copyViewer);
      const pv = $("dmPreview");
      if (pv) pv.addEventListener("click", () => {
        if (!window.CCPreview || !state.current) return;
        const topic = (catalog.find((c) => c.slug === state.slug) || {}).title || "Library";
        const law = typeof lawLabel === "function" ? lawLabel(lawOf(state.slug)) : "";
        window.CCPreview.open(state.current.title, $("dmText").value, (law ? law + " · " : "") + topic);
      });
      modal.addEventListener("click", (e) => { if (e.target === modal) closeViewer(); });
      document.addEventListener("keydown", (e) => {
        const pdf = document.querySelector(".pdf-backdrop.open");
        if (e.key === "Escape" && !pdf) closeViewer();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
