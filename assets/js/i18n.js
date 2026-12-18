/*
 * W2IN Family portal - small bilingual content switcher.
 *
 * Japanese is the canonical content written in the HTML. English
 * translations live in i18n/en.json. Elements opt in with:
 *   data-i18n="key"            text content
 *   data-i18n-html="key"       trusted local HTML
 *   data-i18n-attr="aria-label:key;title:key"
 *
 * No dependencies, no network calls except the local translation file.
 */
(function () {
  'use strict';

  var DEFAULT_LANG = 'ja';
  var SUPPORTED = ['ja', 'en'];
  var STORAGE_KEY = 'w2in.lang';
  var SCRIPT_URL = document.currentScript ? document.currentScript.src : '';
  var SITE_ROOT = SCRIPT_URL ? new URL('../../', SCRIPT_URL) : document.baseURI;

  var current = DEFAULT_LANG;
  var dictionary = null;
  var originals = new Map();
  var originalsHtml = new Map();
  var originalAttrs = new Map();

  function readStoredLang() {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
  }

  function storeLang(lang) {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch (error) {
      /* storage may be unavailable; the language still applies for this page */
    }
  }

  function initialLang() {
    var query = new URLSearchParams(window.location.search).get('lang');
    if (SUPPORTED.indexOf(query) !== -1) return query;
    var stored = readStoredLang();
    if (SUPPORTED.indexOf(stored) !== -1) return stored;
    var browser = (navigator.language || '').toLowerCase();
    return browser.indexOf('ja') === 0 ? 'ja' : 'en';
  }

  function t(key, fallback) {
    if (dictionary && typeof dictionary[key] === 'string') return dictionary[key];
    return fallback !== undefined ? fallback : '';
  }

  function originalText(el) {
    if (!originals.has(el)) originals.set(el, el.textContent);
    return originals.get(el);
  }

  function originalHtml(el) {
    if (!originalsHtml.has(el)) originalsHtml.set(el, el.innerHTML);
    return originalsHtml.get(el);
  }

  function applyText() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var source = originalText(el);
      var value = current === DEFAULT_LANG ? null : t(el.getAttribute('data-i18n'));
      el.textContent = value || source;
    });
  }

  function applyHtml() {
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      var source = originalHtml(el);
      var value = current === DEFAULT_LANG ? null : t(el.getAttribute('data-i18n-html'));
      el.innerHTML = value || source;
    });
  }

  function applyAttrs() {
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      if (!originalAttrs.has(el)) originalAttrs.set(el, new Map());
      var saved = originalAttrs.get(el);
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var idx = pair.indexOf(':');
        if (idx === -1) return;
        var attr = pair.slice(0, idx).trim();
        var key = pair.slice(idx + 1).trim();
        if (!attr || !key) return;
        if (!saved.has(attr)) saved.set(attr, el.getAttribute(attr) || '');
        var value = current === DEFAULT_LANG ? null : t(key);
        el.setAttribute(attr, value || saved.get(attr));
      });
    });
  }

  function updateSwitches() {
    document.querySelectorAll('[data-lang]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-lang') === current));
    });
  }

  function apply() {
    document.documentElement.lang = current;
    applyText();
    applyHtml();
    applyAttrs();
    updateSwitches();
    window.dispatchEvent(new CustomEvent('site:langchange', { detail: { lang: current } }));
  }

  function loadEnglish() {
    if (dictionary) return Promise.resolve(dictionary);
    return fetch(new URL('i18n/en.json', SITE_ROOT), { credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (json) {
        dictionary = json;
        return dictionary;
      })
      .catch(function (error) {
        if (window.console && console.warn) console.warn('i18n: English content is unavailable.', error);
        return null;
      });
  }

  function setLang(lang, persist) {
    if (SUPPORTED.indexOf(lang) === -1) return Promise.resolve(false);
    if (lang === 'en' && !dictionary) {
      return loadEnglish().then(function (dict) {
        if (!dict) return false;
        current = 'en';
        if (persist) storeLang('en');
        apply();
        return true;
      });
    }
    current = lang;
    if (persist) storeLang(lang);
    apply();
    return Promise.resolve(true);
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-lang]');
    if (!button) return;
    var selected = button.getAttribute('data-lang');
    // Clicking the active language toggles to the other available language.
    if (selected === current) {
      selected = current === 'ja' ? 'en' : 'ja';
    }
    setLang(selected, true);
  });

  window.SiteI18n = {
    getLang: function () { return current; },
    setLang: setLang,
    t: t
  };

  setLang(initialLang(), false);
})();
