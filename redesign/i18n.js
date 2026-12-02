// Store Ops 2.0 language layer.
//
// The app is written in English. When the operator picks Bahasa Indonesia in
// Settings > Language, this script translates what the page shows: text nodes
// and the title / aria-label / placeholder / alt / label attributes, including
// everything the page scripts render later (a MutationObserver watches the
// document from the <head> on, so nothing flashes in English first).
//
// Translations live in redesign/i18n-id.js (window.StoreOpsI18nId):
//   exact:    { 'English text': 'Teks Indonesia', ... }   matched on trimmed text
//   patterns: [[/^Claimed by (.+)$/, 'Diklaim $1'], ...]    tried in order when no exact match
//
// Mark any element whose text must never be translated (IDs, SKUs, names,
// user input) with data-no-i18n; the text inside script, style, textarea, code
// and pre is skipped. alert / confirm / prompt messages are translated too.
//
// API: window.StoreOpsI18n.lang ('en' | 'id'), .set(lang) (saves and reloads),
//      .t(text) (translate one string for code that builds text itself),
//      .en(text) (the English phrase a translated text came from, for read-backs).
(() => {
  const storageKey = 'jg-store-lang';
  const supported = ['en', 'id'];
  let lang = 'en';
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (supported.includes(stored)) lang = stored;
  } catch (_error) { /* English when storage is unavailable. */ }

  const root = document.documentElement;
  root.dataset.lang = lang;
  root.lang = lang;

  const source = window.StoreOpsI18nId || { exact: {}, patterns: [] };
  const exact = new Map(Object.entries(source.exact || {}));
  const patterns = Array.isArray(source.patterns) ? source.patterns : [];
  const active = lang === 'id';

  const translate = (text) => {
    if (!active || typeof text !== 'string') return text;
    const trimmed = text.trim();
    // Text without letters is left alone, except times ("13:00-15:00" -> "13.00–15.00").
    if (!trimmed || (!/[A-Za-z]/.test(trimmed) && !/\d:\d\d/.test(trimmed))) return text;
    let next = exact.get(trimmed);
    if (next === undefined) {
      for (const [pattern, replacement] of patterns) {
        if (pattern instanceof RegExp && pattern.test(trimmed)) {
          pattern.lastIndex = 0;
          next = trimmed.replace(pattern, (...match) => {
            if (typeof replacement === 'function') return replacement(...match);
            return String(replacement).replace(/\$(\d)/g, (_all, index) => {
              const value = match[Number(index)] ?? '';
              return exact.get(value) ?? value;
            });
          });
          break;
        }
      }
    }
    if (next === undefined || next === trimmed) return text;
    const lead = text.slice(0, text.indexOf(trimmed[0]));
    const tail = text.slice(text.lastIndexOf(trimmed[trimmed.length - 1]) + 1);
    return lead + next + tail;
  };

  // English source of a translated phrase, for code that reads text back from
  // the page (exact phrases only; anything else comes back unchanged).
  let reverse = null;
  const toEnglish = (text) => {
    if (!active || typeof text !== 'string') return text;
    if (!reverse) {
      reverse = new Map();
      exact.forEach((value, key) => { if (!reverse.has(value)) reverse.set(value, key); });
    }
    return reverse.get(text.trim()) ?? text;
  };

  const api = {
    lang,
    languages: supported,
    t: translate,
    en: toEnglish,
    set(next) {
      if (!supported.includes(next) || next === lang) return;
      try { window.localStorage.setItem(storageKey, next); } catch (_error) { /* Still reload. */ }
      window.location.reload();
    }
  };
  window.StoreOpsI18n = api;
  if (!active) return;

  const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
  const attrs = ['title', 'aria-label', 'placeholder', 'alt', 'data-tooltip', 'label'];
  const optedOut = (element) => Boolean(element.closest('[data-no-i18n],[contenteditable="true"]'));
  // Text inside a textarea / code / pre is never translated, but their
  // placeholder, title and aria-label are.
  const skipped = (element) => !element || skipTags.has(element.tagName) || optedOut(element);
  const attrsSkipped = (element) => !element || optedOut(element);

  // What this script wrote last, per text node and per attribute. Our own
  // output is never translated a second time (an Indonesian word can equal an
  // English key, e.g. "Unit"), while new text a page script writes still is.
  const writtenText = new WeakMap();
  const writtenAttrs = new WeakMap();

  const translateText = (node) => {
    if (writtenText.get(node) === node.data || skipped(node.parentElement)) return;
    const next = translate(node.data);
    if (next !== node.data) {
      node.data = next;
      writtenText.set(node, next);
    }
  };

  const translateAttrs = (element) => {
    if (attrsSkipped(element)) return;
    let written = writtenAttrs.get(element);
    for (const name of attrs) {
      const value = element.getAttribute(name);
      if (!value || written?.[name] === value) continue;
      const next = translate(value);
      if (next !== value) {
        if (!written) writtenAttrs.set(element, (written = {}));
        written[name] = next;
        element.setAttribute(name, next);
      }
    }
    if (element.tagName === 'INPUT' && ['button', 'submit'].includes(element.type) && element.value && written?.value !== element.value) {
      const next = translate(element.value);
      if (next !== element.value) {
        if (!written) writtenAttrs.set(element, (written = {}));
        written.value = next;
        element.value = next;
      }
    }
  };

  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) { translateText(node); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    translateAttrs(node);
    if (skipTags.has(node.tagName)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) translateText(current);
      else translateAttrs(current);
      current = walker.nextNode();
    }
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(walk);
      else if (record.type === 'characterData') translateText(record.target);
      else if (record.type === 'attributes') translateAttrs(record.target);
    }
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attrs });
  document.addEventListener('DOMContentLoaded', () => walk(document.body || root));
  if (document.title) document.title = translate(document.title);

  // Browser dialogs are not in the DOM: translate their message on the way in.
  for (const name of ['alert', 'confirm', 'prompt']) {
    const original = window[name];
    if (typeof original !== 'function') continue;
    window[name] = function translatedDialog(message, ...rest) {
      return original.call(this, typeof message === 'string' ? translate(message) : message, ...rest);
    };
  }
})();
