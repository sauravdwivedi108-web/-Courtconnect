/* ============================================================
   CourtConnect — Draft preview as a formatted PDF page
   CCPreview.open(title, text, meta) shows the draft laid out on
   A4 pages (court-style serif, margins, centred headings). The
   "Save as PDF" button opens the browser's print dialog, where
   "Save as PDF" produces the same formatted PDF.
   ============================================================ */
"use strict";

(function () {
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  /* A line is a heading if it is short and mostly upper-case (e.g., "IN THE COURT OF ...", "AFFIDAVIT") */
  function isHeading(line) {
    const t = line.trim();
    if (t.length < 3 || t.length > 90) return false;
    const letters = t.replace(/[^A-Za-z]/g, "");
    if (letters.length < 3) return false;
    const upper = letters.replace(/[^A-Z]/g, "").length;
    return upper / letters.length > 0.85;
  }

  function formatBody(text) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let blank = 0;
    lines.forEach((raw) => {
      const line = raw.replace(/\s+$/, "");
      if (!line.trim()) { blank++; if (blank < 2) out.push('<div class="gap"></div>'); return; }
      blank = 0;
      if (isHeading(line)) out.push('<p class="h">' + esc(line.trim()) + "</p>");
      else if (/^\s*(\d+|[a-z]|[ivx]+)[.)]\s/i.test(line)) out.push('<p class="num">' + esc(line.trim()) + "</p>");
      else out.push("<p>" + esc(line.trim()) + "</p>");
    });
    return out.join("\n");
  }

  function pageHtml(title, text, meta) {
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' +
      '@page { size: A4; margin: 25mm 22mm 22mm 25mm; }' +
      'html { background: #5b6472; }' +
      'body { margin: 0; padding: 18px 0; font-family: "Times New Roman", Georgia, serif; font-size: 12pt; line-height: 1.6; color: #111; }' +
      '.sheet { background: #fff; width: 210mm; min-height: 297mm; margin: 0 auto; padding: 25mm 22mm 22mm 25mm; box-sizing: border-box; box-shadow: 0 4px 18px rgba(0,0,0,.35); }' +
      '.top { display: flex; justify-content: space-between; font-family: Arial, sans-serif; font-size: 8pt; color: #777; border-bottom: 1px solid #ccc; padding-bottom: 6px; margin-bottom: 18px; }' +
      'h1 { font-size: 14pt; text-align: center; text-transform: uppercase; margin: 0 0 14px; letter-spacing: .03em; }' +
      'p { margin: 0 0 2px; text-align: justify; }' +
      'p.h { text-align: center; font-weight: bold; margin: 8px 0 6px; }' +
      'p.num { padding-left: 2em; text-indent: -1.4em; }' +
      '.gap { height: 9pt; }' +
      '.foot { margin-top: 28px; border-top: 1px solid #ccc; padding-top: 6px; font-family: Arial, sans-serif; font-size: 8pt; color: #777; text-align: center; }' +
      '@media (max-width: 230mm) { .sheet { width: 100%; padding: 14mm 10mm; min-height: 0; } }' +
      '@media print { html { background: #fff; } body { padding: 0; } .sheet { box-shadow: none; width: auto; min-height: 0; padding: 0; margin: 0; } }' +
      '</style></head><body><div class="sheet">' +
      '<div class="top"><span>CourtConnect · Draft for reference</span><span>' + esc(meta || "") + '</span></div>' +
      '<h1>' + esc(title) + '</h1>' + formatBody(text) +
      '<div class="foot">Educational drafting aid — verify the format, stamp duty, court fees and section references before use.</div>' +
      '</div></body></html>';
  }

  let backdrop = null;
  function ensureModal() {
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.className = "pdf-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", "Draft preview");
    backdrop.innerHTML =
      '<div class="pdf-modal">' +
        '<div class="pdf-modal-head">' +
          '<h3 id="pdfTitle">Preview</h3>' +
          '<button class="btn btn-primary btn-sm" type="button" id="pdfSave">⬇ Save as PDF</button>' +
          '<button class="modal-close" type="button" id="pdfClose" aria-label="Close preview">✕</button>' +
        '</div>' +
        '<iframe id="pdfFrame" title="Formatted draft preview"></iframe>' +
      '</div>';
    document.body.appendChild(backdrop);
    const close = () => { backdrop.classList.remove("open"); };
    backdrop.querySelector("#pdfClose").addEventListener("click", close);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && backdrop.classList.contains("open")) { e.stopPropagation(); close(); } }, true);
    backdrop.querySelector("#pdfSave").addEventListener("click", () => {
      const fr = backdrop.querySelector("#pdfFrame");
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { /* noop */ }
    });
    return backdrop;
  }

  window.CCPreview = {
    html: pageHtml,
    open(title, text, meta) {
      const m = ensureModal();
      m.querySelector("#pdfTitle").textContent = "Preview — " + (title || "Draft");
      m.querySelector("#pdfFrame").srcdoc = pageHtml(title || "Draft", text, meta);
      m.classList.add("open");
    }
  };

  /* Any [data-preview-target] button previews that element's text */
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preview-target]");
    if (!btn) return;
    const el = document.getElementById(btn.dataset.previewTarget);
    if (!el) return;
    window.CCPreview.open(btn.dataset.previewTitle || "Draft", el.value !== undefined && el.tagName === "TEXTAREA" ? el.value : (el.innerText || el.textContent), btn.dataset.previewMeta || "");
  });
})();
