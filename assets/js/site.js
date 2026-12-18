/*
 * W2IN Family portal - navigation, theme and small data renderers.
 * Dependency-free. All data files are local; no third-party requests.
 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var SCRIPT_URL = document.currentScript ? document.currentScript.src : '';
  var SITE_ROOT = SCRIPT_URL ? new URL('../../', SCRIPT_URL) : doc.baseURI;

  function t(key, ja, en) {
    var fallback = root.lang === 'en' ? en : ja;
    return window.SiteI18n ? window.SiteI18n.t(key, fallback) : fallback;
  }

  function onLangChange(callback) {
    window.addEventListener('site:langchange', callback);
  }

  /* ---------------------------------------------------------------- theme */

  var themeButton = doc.getElementById('theme-toggle');
  var themeMeta = doc.querySelector('meta[name="theme-color"]');

  function applyTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#0d141b' : '#f4f7fa');
    if (themeButton) {
      themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
    }
    if (persist === false) return;
    try {
      window.localStorage.setItem('w2in.theme', theme);
    } catch (error) {
      /* not fatal */
    }
  }

  if (themeButton) {
    themeButton.addEventListener('click', function () {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  /* Keep the toggle's state and theme-color in sync with the inline head script. */
  applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light', false);

  /* Preview aid for screenshots: ?theme=light|dark, not persisted. */
  var previewTheme = new URLSearchParams(window.location.search).get('theme');
  if (previewTheme === 'light' || previewTheme === 'dark') applyTheme(previewTheme, false);

  /* ------------------------------------------------------------- mobile nav */

  var navToggle = doc.querySelector('.nav-toggle');
  var nav = doc.getElementById('site-nav');

  function closeNav() {
    if (!navToggle || !nav) return;
    navToggle.setAttribute('aria-expanded', 'false');
    nav.removeAttribute('data-open');
  }

  if (navToggle && nav) {
    navToggle.addEventListener('click', function () {
      var open = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!open));
      if (open) nav.removeAttribute('data-open');
      else nav.setAttribute('data-open', 'true');
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeNav();
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
        closeNav();
        navToggle.focus();
      }
    });

    var wide = window.matchMedia('(min-width: 921px)');
    var onWide = function (event) {
      if (event.matches) closeNav();
    };
    if (wide.addEventListener) wide.addEventListener('change', onWide);
    else if (wide.addListener) wide.addListener(onWide);
  }

  /* ---------------------------------------------------------------- releases */

  var releases = null;

  function channelLabel(channel) {
    return channel === 'stable'
      ? t('release.stable', '安定版', 'Stable')
      : t('release.prerelease', 'プレリリース', 'Pre-release');
  }

  function selectRelease(entry, el) {
    if (el.getAttribute('data-channel') === 'prerelease' && entry.prerelease) return entry.prerelease;
    return entry.stable || entry.prerelease;
  }

  function releaseChannel(entry, release) {
    return entry.stable && entry.stable === release ? 'stable' : 'prerelease';
  }

  function assetUrl(entry, release, name) {
    return entry.releases + '/download/' + encodeURIComponent(release.tag) + '/' + encodeURIComponent(name);
  }

  function releaseFileGroup(entry, release, channel) {
    var group = doc.createElement('div');
    group.className = 'release-files-group';

    var head = doc.createElement('p');
    head.className = 'release-files-head';
    var tag = doc.createElement('a');
    tag.className = 'tag ' + (channel === 'stable' ? 'tag-stable' : 'tag-pre');
    tag.href = entry.releases + '/tag/' + encodeURIComponent(release.tag);
    tag.textContent = release.tag;
    var label = doc.createElement('span');
    label.className = 'release-channel';
    label.textContent = channelLabel(channel);
    head.appendChild(tag);
    head.appendChild(label);
    if (release.publishedAt) {
      var date = doc.createElement('span');
      date.className = 'release-date';
      date.textContent = release.publishedAt;
      head.appendChild(date);
    }
    group.appendChild(head);

    var buttons = doc.createElement('div');
    buttons.className = 'release-files-buttons';
    (release.assets || []).forEach(function (name) {
      var primary = /\.(apk|w2in)$/i.test(name);
      var link = doc.createElement('a');
      link.className = 'btn btn-download' + (primary ? '' : ' btn-download-aux');
      link.href = assetUrl(entry, release, name);
      link.textContent = name;
      if (primary) {
        var mark = doc.createElement('span');
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = ' ↓';
        link.appendChild(mark);
      }
      buttons.appendChild(link);
    });
    group.appendChild(buttons);
    return group;
  }

  function renderReleaseFiles() {
    if (!releases) return;

    doc.querySelectorAll('[data-release-files]').forEach(function (el) {
      var repo = el.getAttribute('data-release-files');
      var entry = releases.repositories && releases.repositories[repo];
      if (!entry) return;
      var requested = el.getAttribute('data-channel') || 'default';
      var groups = [];
      if (requested === 'all') {
        if (entry.stable) groups.push(['stable', entry.stable]);
        if (entry.prerelease) groups.push(['prerelease', entry.prerelease]);
      } else if (requested === 'prerelease') {
        if (entry.prerelease) groups.push(['prerelease', entry.prerelease]);
      } else {
        var release = entry.stable || entry.prerelease;
        if (release) groups.push([releaseChannel(entry, release), release]);
      }
      if (!groups.length) return;
      el.replaceChildren();
      groups.forEach(function (pair) {
        el.appendChild(releaseFileGroup(entry, pair[1], pair[0]));
      });
    });
  }

  function renderReleases() {
    if (!releases) return;

    doc.querySelectorAll('[data-release]').forEach(function (el) {
      var repo = el.getAttribute('data-release');
      var entry = releases.repositories && releases.repositories[repo];
      if (!entry) return;
      var release = selectRelease(entry, el);
      if (!release) return;
      var channel = releaseChannel(entry, release);

      var tag = doc.createElement('a');
      tag.className = 'tag ' + (channel === 'stable' ? 'tag-stable' : 'tag-pre');
      tag.href = entry.releases + '/tag/' + encodeURIComponent(release.tag);
      tag.textContent = release.tag;

      var label = doc.createElement('span');
      label.className = 'release-channel';
      label.textContent = channelLabel(channel);

      el.replaceChildren(tag, label);
    });

    doc.querySelectorAll('[data-release-assets]').forEach(function (el) {
      var repo = el.getAttribute('data-release-assets');
      var entry = releases.repositories && releases.repositories[repo];
      if (!entry) return;
      var release = selectRelease(entry, el);
      if (!release || !release.assets || release.assets.length === 0) return;
      el.replaceChildren();
      release.assets.forEach(function (name, index) {
        if (index) el.appendChild(doc.createTextNode(' · '));
        var link = doc.createElement('a');
        link.href = entry.releases + '/download/' + encodeURIComponent(release.tag) + '/' + encodeURIComponent(name);
        link.textContent = name;
        el.appendChild(link);
      });
    });

    doc.querySelectorAll('[data-release-checked]').forEach(function (el) {
      var value = releases.checkedAt;
      if (!value) {
        el.textContent = '';
        return;
      }
      var locale = root.lang === 'en' ? 'en-GB' : 'ja-JP';
      var date = new Date(value + 'T00:00:00Z');
      var text = isNaN(date.getTime())
        ? value
        : new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
      el.textContent = text;
      el.setAttribute('datetime', value);
    });

    renderReleaseFiles();
  }

  if (doc.querySelector('[data-release], [data-release-files], [data-release-assets], [data-release-checked]')) {
    fetch(new URL('data/releases.json', SITE_ROOT), { credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (json) {
        releases = json;
        renderReleases();
        onLangChange(renderReleases);
      })
      .catch(function (error) {
        /* Static fallbacks and GitHub Releases links remain usable. */
        if (window.console && console.warn) console.warn('releases: using static fallbacks.', error);
      });
  }

  /* ------------------------------------------------------- third-party inputs */

  var thirdParty = null;
  var thirdPartyLang = null;

  function safeHttpsUrl(value) {
    try {
      var url = new URL(value, doc.baseURI);
      return url.protocol === 'https:' ? url.href : null;
    } catch (error) {
      return null;
    }
  }

  function localText(value) {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') return value[root.lang] || value.ja || value.en || '';
    return '';
  }

  function localAsset(value) {
    if (typeof value !== 'string' || !value) return null;
    try {
      var url = new URL(value, doc.baseURI);
      if (url.origin !== window.location.origin) return null;
      if (!/\.(png|jpe?g|gif|webp|svg)$/i.test(url.pathname)) return null;
      return url.href;
    } catch (error) {
      return null;
    }
  }

  function renderThirdParty() {
    if (!thirdParty || !Array.isArray(thirdParty.items)) return;
    if (thirdPartyLang === root.lang) return;
    thirdPartyLang = root.lang;

    var list = doc.getElementById('third-party-list');
    var empty = doc.getElementById('third-party-empty');
    if (!list) return;

    list.replaceChildren();
    if (thirdParty.items.length === 0) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    thirdParty.items.forEach(function (item) {
      var li = doc.createElement('li');
      li.className = 'third-party-item';
      var text = doc.createElement('div');
      text.className = 'third-party-text';

      var heading = doc.createElement('h3');
      heading.className = 'product-title third-party-name';
      var name = item.url ? doc.createElement('a') : doc.createElement('span');
      var href = item.url ? safeHttpsUrl(item.url) : null;
      name.textContent = item.name || '';
      if (href) name.href = href;
      heading.appendChild(name);
      text.appendChild(heading);

      var meta = doc.createElement('p');
      meta.className = 'product-meta third-party-meta';
      [item.author, item.version ? 'v' + item.version : '', item.license].forEach(function (value) {
        if (!value) return;
        var span = doc.createElement('span');
        span.textContent = value;
        meta.appendChild(span);
      });
      if (meta.childNodes.length) text.appendChild(meta);

      var description = doc.createElement('p');
      description.className = 'small third-party-desc';
      description.textContent = localText(item.description);
      text.appendChild(description);

      ['verification', 'maintainerVerification'].forEach(function (key) {
        var value = localText(item[key]);
        if (!value) return;
        var note = doc.createElement('p');
        note.className = 'fine ' + (key === 'verification' ? 'third-party-verification' : 'third-party-maintainer');
        note.textContent = value;
        text.appendChild(note);
      });

      if (href) {
        var links = doc.createElement('p');
        links.className = 'third-party-links';
        var link = doc.createElement('a');
        link.className = 'small-link';
        link.href = href;
        link.textContent = href.replace(/^https:\/\//, '').replace(/\/$/, '');
        links.appendChild(link);
        text.appendChild(links);
      }

      var media = doc.createElement('div');
      media.className = 'third-party-media';
      var images = Array.isArray(item.images) ? item.images : [];
      images.forEach(function (image) {
        if (!image || typeof image !== 'object') return;
        var src = localAsset(image.src);
        if (!src) return;
        var figure = doc.createElement('figure');
        figure.className = 'third-party-figure';
        var img = doc.createElement('img');
        img.src = src;
        img.alt = localText(image.alt);
        img.loading = 'lazy';
        img.decoding = 'async';
        if (typeof image.width === 'number' && image.width > 0) img.width = image.width;
        if (typeof image.height === 'number' && image.height > 0) img.height = image.height;
        figure.appendChild(img);
        var caption = localText(image.caption);
        if (caption) {
          var figcaption = doc.createElement('figcaption');
          figcaption.textContent = caption;
          figure.appendChild(figcaption);
        }
        media.appendChild(figure);
      });

      li.appendChild(text);
      if (media.childNodes.length) {
        li.appendChild(media);
        li.className += ' has-media';
      }
      list.appendChild(li);
    });
  }

  if (doc.getElementById('third-party-list')) {
    fetch(new URL('data/third-party-inputs.json', SITE_ROOT), { credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (json) {
        thirdParty = json;
        renderThirdParty();
        onLangChange(renderThirdParty);
      })
      .catch(function (error) {
        /* The documented empty state stays visible. */
        if (window.console && console.warn) console.warn('third-party inputs: using empty state.', error);
      });
  }

  /* ---------------------------------------------------------------- footer */

  doc.querySelectorAll('[data-current-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
