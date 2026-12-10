/* ============================================================
   CourtConnect — Admin panel
   Multi-user login (admin / anchal), custom templates, custom
   judgments, password change. Client-side demo auth (SHA-256).
   ============================================================ */
"use strict";

(function () {
  const USERS_KEY = "cc_admin_users";
  const SESSION_KEY = "cc_admin_session";
  const DEFAULT_USERS = { admin: "admin123", anchal: "55555" };

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function msg(el, text, ok) {
    if (!el) return;
    el.innerHTML = "";
    if (!text) return;
    const d = document.createElement("div");
    d.className = "admin-msg " + (ok ? "ok" : "err");
    d.textContent = text;
    el.appendChild(d);
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }
  /* Demo auth — passwords stored/compared in the browser only. */
  function readUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) { /* noop */ }
    return null;
  }
  function storedUsers() {
    return readUsers() || Object.assign({}, DEFAULT_USERS);
  }
  function persistUsers(users) {
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch (e) { /* noop */ }
  }
  function currentUser() {
    try { return sessionStorage.getItem(SESSION_KEY) || ""; } catch (e) { return ""; }
  }
  function setLoggedIn(user) {
    try {
      if (user) sessionStorage.setItem(SESSION_KEY, user);
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) { /* noop */ }
  }

  /* ---------- views ---------- */
  function showLogin() {
    $("loginView").hidden = false;
    $("panelView").hidden = true;
  }
  function showPanel() {
    $("loginView").hidden = true;
    $("panelView").hidden = false;
    const who = document.querySelector("#panelView .whoami");
    if (who) who.textContent = "Logged in as: " + currentUser();
    renderLists();
  }

  /* ---------- login ---------- */
  async function tryLogin() {
    const uname = $("loginUser").value.trim().toLowerCase();
    const pw = $("loginPw").value;
    if (!uname || !pw) { msg($("loginMsg"), "Enter both username and password.", false); return; }
    const users = storedUsers();
    if (users[uname] && users[uname] === pw) {
      setLoggedIn(uname);
      msg($("loginMsg"), ""); $("loginPw").value = "";
      showPanel();
    } else {
      msg($("loginMsg"), "Wrong username or password.", false);
    }
  }

  /* ---------- tabs ---------- */
  function initTabs() {
    const tabs = document.querySelectorAll(".admin-tabs button");
    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        tabs.forEach(b => b.classList.toggle("active", b === btn));
        ["templates", "acts", "judgments", "settings"].forEach(name => {
          const el = $("tab" + name.charAt(0).toUpperCase() + name.slice(1));
          if (el) el.hidden = (btn.dataset.tab !== name);
        });
      });
    });
  }

  /* ---------- drafts (by law) ---------- */
  function allActs() {
    if (typeof BARE_ACTS === "undefined") return [];
    const seen = {};
    const out = [];
    BARE_ACTS.forEach((g) => g.acts.forEach((a) => { if (!seen[a.t]) { seen[a.t] = 1; out.push(a.t); } }));
    return out.sort((x, y) => x.localeCompare(y));
  }
  function initDraftForm() {
    const laws = typeof LAW_CATEGORIES !== "undefined" ? LAW_CATEGORIES : [];
    $("tplLaw").innerHTML = '<option value="">— Choose the law —</option>' +
      laws.map((l) => `<option value="${l.id}">${escapeHtml(l.label)}</option>`).join("");
    $("tplAct").innerHTML = '<option value="">— Not specific to one act —</option>' +
      allActs().map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
    const cat = window.DRAFTS_CATALOG || [];
    const fillTopics = () => {
      const law = $("tplLaw").value;
      const list = cat.filter((c) => !law || (typeof TOPIC_LAW !== "undefined" && TOPIC_LAW[c.slug] === law));
      $("tplTopic").innerHTML = '<option value="">— None —</option>' +
        list.map((c) => `<option value="${c.slug}">${escapeHtml(c.title)}</option>`).join("");
    };
    fillTopics();
    $("tplLaw").addEventListener("change", fillTopics);
    $("tplFilter").addEventListener("change", renderTemplates);
    $("tplFile").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        $("tplContent").value = String(r.result || "");
        if (!$("tplTitle").value) $("tplTitle").value = f.name.replace(/\.[^.]+$/, "");
      };
      r.readAsText(f);
    });
    $("tplPreviewBtn").addEventListener("click", () => {
      if (!window.CCPreview) return;
      const law = $("tplLaw").value;
      window.CCPreview.open($("tplTitle").value.trim() || "Draft", $("tplContent").value,
        (law ? lawLabel(law) : "") + ($("tplAct").value ? " · " + $("tplAct").value : ""));
    });
  }
  function renderTemplates() {
    const list = $("tplList");
    const all = window.CCStore.getTemplates().slice().reverse();
    const filter = $("tplFilter");
    const want = filter.value;
    const laws = (typeof LAW_CATEGORIES !== "undefined" ? LAW_CATEGORIES : []).filter((l) => all.some((t) => (t.law || "general") === l.id));
    filter.innerHTML = '<option value="">All laws (' + all.length + ')</option>' +
      laws.map((l) => `<option value="${l.id}">${escapeHtml(l.label)} (${all.filter((t) => (t.law || "general") === l.id).length})</option>`).join("");
    filter.value = laws.some((l) => l.id === want) ? want : "";
    const items = all.filter((t) => !filter.value || (t.law || "general") === filter.value);
    if (!items.length) {
      list.innerHTML = '<p style="color:var(--ink-soft)">No uploaded drafts yet.</p>';
      return;
    }
    list.innerHTML = items.map((t) => `
      <div class="admin-list-item">
        <h4>${escapeHtml(t.title) || "Untitled"}</h4>
        <p><span class="chip">${escapeHtml(lawLabel(t.law || "general"))}</span>${t.act ? ' <span class="chip">' + escapeHtml(t.act) + "</span>" : ""}${t.topic ? ' <span class="chip">Library: ' + escapeHtml(t.topic) + "</span>" : ""}</p>
        <p>Added ${new Date(t.addedAt || Date.now()).toLocaleDateString()} ${tagHtml(t.note)}</p>
        <div class="row-actions">
          <button class="btn btn-outline btn-sm" type="button" data-pdf="${t.id}">👁 Preview PDF</button>
          <button class="btn btn-outline btn-sm" type="button" data-prev="tpl-${t.id}">Text / hide</button>
          <button class="btn btn-outline btn-sm" type="button" data-del="tpl-${t.id}" style="color:var(--danger);border-color:var(--danger)">Delete</button>
        </div>
        <div class="preview" id="tpl-${t.id}" hidden></div>
      </div>`).join("");
    items.forEach((t) => {
      const pv = $("tpl-" + t.id);
      if (pv) pv.textContent = t.content || "";
    });
  }
  function tagHtml(note) {
    return note ? "· <strong>Note:</strong> " + escapeHtml(note) : "";
  }
  function addTemplate() {
    const law = $("tplLaw").value;
    const act = $("tplAct").value;
    const topic = $("tplTopic").value;
    const title = $("tplTitle").value.trim();
    const content = $("tplContent").value.trim();
    const note = $("tplNote").value.trim();
    if (!law) { msg($("tplMsg"), "Choose the law this draft belongs to.", false); return; }
    if (!title || !content) { msg($("tplMsg"), "Title and document text are required.", false); return; }
    window.CCStore.saveTemplate({
      id: window.CCStore.uid(), law, act, topic, title, content, note, addedAt: Date.now()
    });
    msg($("tplMsg"), "Draft uploaded under " + lawLabel(law) + " — visible on the Drafting Desk.", true);
    $("tplTitle").value = ""; $("tplContent").value = ""; $("tplNote").value = ""; $("tplFile").value = "";
    renderTemplates();
  }

  /* ---------- bare-act sections ---------- */
  function initActForm() {
    const acts = allActs();
    $("actName").innerHTML = '<option value="">— Choose the act —</option>' +
      acts.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
    $("actFilter").addEventListener("change", renderActSections);
  }
  function secSort(a, b) {
    const na = parseFloat(a.no), nb = parseFloat(b.no);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return String(a.no).localeCompare(String(b.no), undefined, { numeric: true });
  }
  function renderActSections() {
    const list = $("actList");
    const all = window.CCStore.getActSections();
    const filter = $("actFilter");
    const want = filter.value;
    const acts = Array.from(new Set(all.map((x) => x.act))).sort();
    filter.innerHTML = '<option value="">All acts (' + all.length + ' sections)</option>' +
      acts.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join("");
    filter.value = acts.includes(want) ? want : "";
    const items = all.filter((x) => !filter.value || x.act === filter.value).sort((a, b) => a.act.localeCompare(b.act) || secSort(a, b));
    if (!items.length) {
      list.innerHTML = '<p style="color:var(--ink-soft)">No sections written yet.</p>';
      return;
    }
    list.innerHTML = items.map((x) => `
      <div class="admin-list-item">
        <h4>S. ${escapeHtml(x.no)} — ${escapeHtml(x.title)}</h4>
        <p><span class="chip">${escapeHtml(x.act)}</span>${x.chapter ? " " + escapeHtml(x.chapter) : ""}</p>
        <div class="row-actions">
          <button class="btn btn-outline btn-sm" type="button" data-prev="act-${x.id}">Text / hide</button>
          <button class="btn btn-outline btn-sm" type="button" data-del="act-${x.id}" style="color:var(--danger);border-color:var(--danger)">Delete</button>
        </div>
        <div class="preview" id="act-${x.id}" hidden></div>
      </div>`).join("");
    items.forEach((x) => { const el = $("act-" + x.id); if (el) el.textContent = x.text || ""; });
  }
  function addActSection() {
    const act = $("actName").value;
    const chapter = $("actChapter").value.trim();
    const no = $("actSecNo").value.trim();
    const title = $("actSecTitle").value.trim();
    const text = $("actSecText").value.trim();
    if (!act || !no || !title || !text) { msg($("actMsg"), "Act, section number, heading and text are required.", false); return; }
    window.CCStore.saveActSection({ id: window.CCStore.uid(), act, chapter, no, title, text, addedAt: Date.now() });
    msg($("actMsg"), "Section " + no + " added to " + act + " — visible on Bare Acts.", true);
    $("actSecNo").value = ""; $("actSecTitle").value = ""; $("actSecText").value = "";
    renderActSections();
  }

  /* ---------- judgments ---------- */
  function renderJudgments() {
    const list = $("jList");
    const items = window.CCStore.getJudgments().slice().reverse();
    if (!items.length) {
      list.innerHTML = '<p style="color:var(--ink-soft)">No custom judgments yet.</p>';
      return;
    }
    list.innerHTML = items.map((j) => `
      <div class="admin-list-item">
        <h4>${escapeHtml(j.t)}</h4>
        <p><span class="chip">${escapeHtml(j.tag) || "General"}</span> ${escapeHtml(j.hold)}</p>
        <div class="row-actions">
          <button class="btn btn-outline btn-sm" type="button" data-del="judge-${j.id}" style="color:var(--danger);border-color:var(--danger)">Delete</button>
        </div>
      </div>`).join("");
  }
  function addJudgment() {
    const t = $("jTitle").value.trim();
    const tag = $("jTag").value.trim() || "General";
    const hold = $("jHold").value.trim();
    if (!t || !hold) { msg($("jMsg"), "Case name and holding are required.", false); return; }
    window.CCStore.saveJudgment({
      id: window.CCStore.uid(), t, tag, hold, addedAt: Date.now()
    });
    msg($("jMsg"), "Judgment added — visible on Landmark Judgments.", true);
    $("jTitle").value = ""; $("jTag").value = ""; $("jHold").value = "";
    renderJudgments();
  }

  /* ---------- delete delegation ---------- */
  function initDeletes() {
    document.addEventListener("click", (e) => {
      const del = e.target.closest("[data-del]");
      if (!del) return;
      const kind = del.dataset.del.split("-")[0];
      const id = del.dataset.del.split("-").slice(1).join("-");
      if (kind === "tpl") { window.CCStore.removeTemplate(id); renderTemplates(); }
      if (kind === "judge") { window.CCStore.removeJudgment(id); renderJudgments(); }
      if (kind === "act") { window.CCStore.removeActSection(id); renderActSections(); }
    });
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pdf]");
      if (!b || !window.CCPreview) return;
      const t = window.CCStore.getTemplates().find((x) => x.id === b.dataset.pdf);
      if (t) window.CCPreview.open(t.title, t.content, lawLabel(t.law || "general") + (t.act ? " · " + t.act : ""));
    });
    document.addEventListener("click", (e) => {
      const pv = e.target.closest("[data-prev]");
      if (!pv) return;
      const el = $(pv.dataset.prev);
      if (!el) return;
      el.hidden = !el.hidden;
      pv.textContent = el.hidden ? "Text / hide" : "Hide text";
    });
  }

  /* ---------- settings ---------- */
  async function changePassword() {
    const user = currentUser();
    if (!user) { msg($("pwMsg"), "Not logged in.", false); return; }
    const cur = $("curPw").value;
    const n1 = $("newPw").value;
    const n2 = $("newPw2").value;
    if (!cur || !n1) { msg($("pwMsg"), "Fill current and new password.", false); return; }
    if (n1.length < 6) { msg($("pwMsg"), "New password must be at least 6 characters.", false); return; }
    if (n1 !== n2) { msg($("pwMsg"), "New passwords do not match.", false); return; }
    const users = storedUsers();
    if (users[user] !== cur) {
      msg($("pwMsg"), "Current password is incorrect.", false); return;
    }
    users[user] = n1;
    persistUsers(users);
    msg($("pwMsg"), "Password changed.", true);
    $("curPw").value = ""; $("newPw").value = ""; $("newPw2").value = "";
  }

  /* ---------- render all lists ---------- */
  function renderLists() {
    renderTemplates();
    renderActSections();
    renderJudgments();
  }

  /* ---------- init ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    $("loginBtn").addEventListener("click", tryLogin);
    $("loginPw").addEventListener("keydown", (e) => { if (e.key === "Enter") tryLogin(); });
    $("loginUser").addEventListener("keydown", (e) => { if (e.key === "Enter") tryLogin(); });
    $("tplAddBtn").addEventListener("click", addTemplate);
    $("jAddBtn").addEventListener("click", addJudgment);
    $("actAddBtn").addEventListener("click", addActSection);
    initDraftForm();
    initActForm();
    $("changePwBtn").addEventListener("click", changePassword);
    $("logoutBtn").addEventListener("click", () => { setLoggedIn(null); showLogin(); });
    initTabs();
    initDeletes();
    if (currentUser() && readUsers()) showPanel(); else showLogin();
  });
})();
