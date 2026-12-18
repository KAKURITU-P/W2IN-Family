(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var API = "api/";
  var DRAFTS_KEY = "w2in.journal.drafts";
  var AUTHOR_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
  var SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
  var TITLES = ["development-team", "maintainer", "contributor"];
  var state = {
    session: null,
    authors: {},
    authorsOriginal: { text: null, obj: null, sha: null },
    articles: [],
    current: null,
    original: { metaText: "", metaObj: null, markdown: "", articleSha: null, bodySha: null },
    primaryAuthors: [],
    coAuthors: [],
    articleImages: [],
    pendingImages: [],
    drafts: {},
    snapshot: "",
    dirty: false,
    busy: false,
  };

  function t(key, fallback) {
    return window.SiteI18n ? window.SiteI18n.t(key, fallback) : fallback;
  }

  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function sameJson(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function normalizeMeta(meta) {
    var copy = clone(meta || {});
    ["coAuthors", "categories", "tags", "images"].forEach(function (key) {
      if (Array.isArray(copy[key]) && !copy[key].length) delete copy[key];
    });
    if (copy.translations && !Object.keys(copy.translations).length) delete copy.translations;
    if (copy.draft === false) delete copy.draft;
    if (!copy.updatedAt) delete copy.updatedAt;
    if (!copy.profileUrl) delete copy.profileUrl;
    ["title", "summary"].forEach(function (key) {
      if (!copy[key]) return;
      Object.keys(copy[key]).forEach(function (lang) { if (!copy[key][lang]) delete copy[key][lang]; });
      if (!Object.keys(copy[key]).length) delete copy[key];
    });
    return copy;
  }

  function message(id, text, isError) {
    var box = $(id);
    if (!box) return;
    box.hidden = false;
    box.textContent = text;
    box.classList.toggle("is-error", Boolean(isError));
  }

  function parseJson(text, label) {
    try {
      return JSON.parse(text);
    } catch (error) {
      throw new Error(label + ": " + error.message);
    }
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function slugify(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
  }

  function splitList(value) {
    return String(value || "").split(",").map(function (item) { return item.trim(); }).filter(Boolean);
  }

  function joinList(value) {
    return Array.isArray(value) ? value.join(", ") : "";
  }

  function applyTheme() {
    var theme = "light";
    try { theme = localStorage.getItem("w2in.theme") || theme; } catch (error) { /* ignore */ }
    setTheme(theme);
  }

  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var button = $("theme-toggle");
    if (button) button.setAttribute("aria-pressed", String(theme === "dark"));
  }

  async function api(path, options) {
    var opts = options || {};
    var headers = Object.assign({ accept: "application/json" }, opts.headers || {});
    if (opts.method && opts.method !== "GET") {
      headers["x-w2in-csrf"] = "1";
      if (opts.body) headers["content-type"] = "application/json";
    }
    var response = await fetch(API + path, Object.assign({ credentials: "same-origin" }, opts, { headers: headers }));
    var data = {};
    try { data = await response.json(); } catch (error) { /* no JSON */ }
    if (!response.ok) {
      var failure = new Error(data.error || ("HTTP " + response.status));
      if (Array.isArray(data.paths)) failure.paths = data.paths;
      throw failure;
    }
    return data;
  }

  function titleLabel(title) {
    var map = {
      "development-team": ["journal.title.developmentTeam", "開発チーム"],
      "maintainer": ["journal.title.maintainer", "メンテナー"],
      "contributor": ["journal.title.contributor", "コントリビューター"],
    };
    return t(map[title][0], map[title][1]);
  }

  function authorEntry(id) {
    return state.authors[id] || { name: id, titles: [] };
  }

  function titleBadge(title) {
    var span = document.createElement("span");
    span.className = "title-badge title-badge--" + title;
    span.textContent = titleLabel(title);
    return span;
  }

  function showView(name) {
    document.querySelectorAll(".admin-view").forEach(function (view) {
      view.hidden = view.id !== "view-" + name;
    });
    document.querySelectorAll(".admin-tab").forEach(function (button) {
      var active = button.getAttribute("data-view") === name;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
  }

  function renderAuthorPicker() {
    var picker = $("author-picker");
    picker.replaceChildren();
    var ids = Object.keys(state.authors).sort();
    if (!ids.length) {
      var option = document.createElement("option");
      option.value = "";
      option.textContent = t("admin.msg.noAuthors", "著者が登録されていません");
      picker.appendChild(option);
      return;
    }
    ids.forEach(function (id) {
      var option = document.createElement("option");
      option.value = id;
      option.textContent = id + " (" + authorEntry(id).name + ")";
      picker.appendChild(option);
    });
  }

  function authorRow(id, role) {
    var li = document.createElement("li");
    var info = authorEntry(id);
    var name = document.createElement("span");
    name.className = "admin-author-name";
    if (info.profileUrl) {
      var link = document.createElement("a");
      link.href = info.profileUrl;
      link.textContent = info.name;
      name.appendChild(link);
    } else {
      name.textContent = info.name;
    }
    li.appendChild(name);
    (info.titles || []).forEach(function (title) { li.appendChild(titleBadge(title)); });

    var tools = document.createElement("span");
    tools.className = "admin-author-tools-inline";
    [["↑", -1], ["↓", 1]].forEach(function (pair) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = pair[0];
      button.addEventListener("click", function () {
        var list = role === "primary" ? state.primaryAuthors : state.coAuthors;
        var index = list.indexOf(id);
        var target = index + pair[1];
        if (target < 0 || target >= list.length) return;
        list.splice(index, 1);
        list.splice(target, 0, id);
        renderAuthorLists();
        syncJsonFromForm();
        markDirty();
      });
      tools.appendChild(button);
    });
    var remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", t("admin.remove", "削除") + ": " + info.name);
    remove.addEventListener("click", function () {
      var list = role === "primary" ? state.primaryAuthors : state.coAuthors;
      list.splice(list.indexOf(id), 1);
      renderAuthorLists();
      syncJsonFromForm();
      markDirty();
    });
    tools.appendChild(remove);
    li.appendChild(tools);
    return li;
  }

  function renderAuthorLists() {
    var primary = $("primary-authors");
    var co = $("coauthors");
    primary.replaceChildren();
    co.replaceChildren();
    if (!state.primaryAuthors.length) {
      var empty = document.createElement("li");
      empty.className = "muted";
      empty.textContent = t("admin.none", "なし");
      primary.appendChild(empty);
    } else {
      state.primaryAuthors.forEach(function (id) { primary.appendChild(authorRow(id, "primary")); });
    }
    if (!state.coAuthors.length) {
      var emptyCo = document.createElement("li");
      emptyCo.className = "muted";
      emptyCo.textContent = t("admin.none", "なし");
      co.appendChild(emptyCo);
    } else {
      state.coAuthors.forEach(function (id) { co.appendChild(authorRow(id, "co")); });
    }
  }

  function addAuthor(role) {
    var id = $("author-picker").value;
    if (!id) return;
    if (state.primaryAuthors.indexOf(id) !== -1 || state.coAuthors.indexOf(id) !== -1) {
      message("editor-message", t("admin.msg.authorAlreadySelected", "この著者はすでに選択されています。"), true);
      return;
    }
    (role === "primary" ? state.primaryAuthors : state.coAuthors).push(id);
    renderAuthorLists();
    syncJsonFromForm();
    markDirty();
  }

  function renderNewAuthorTitles() {
    var box = $("new-author-titles");
    var checked = [];
    box.querySelectorAll("input:checked").forEach(function (input) { checked.push(input.value); });
    box.replaceChildren();
    TITLES.forEach(function (title) {
      var label = document.createElement("label");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.value = title;
      input.checked = checked.indexOf(title) !== -1;
      label.appendChild(input);
      label.appendChild(document.createTextNode(" " + titleLabel(title)));
      box.appendChild(label);
    });
  }

  function registerAuthor() {
    var id = $("new-author-id").value.trim();
    if (!AUTHOR_RE.test(id)) {
      message("editor-message", t("admin.msg.invalidAuthorId", "著者IDは小文字英数字とハイフンで入力してください。"), true);
      return;
    }
    if (state.authors[id]) {
      message("editor-message", t("admin.msg.authorExists", "この著者IDはすでに登録されています。"), true);
      return;
    }
    var name = $("new-author-name").value.trim();
    if (!name) {
      message("editor-message", t("admin.msg.authorNameRequired", "著者名は必須です。"), true);
      return;
    }
    var profile = $("new-author-profile").value.trim();
    if (profile && !/^https:\/\//.test(profile)) {
      message("editor-message", t("admin.msg.httpsRequired", "プロフィールURLは https:// で始めてください。"), true);
      return;
    }
    var titles = [];
    $("new-author-titles").querySelectorAll("input:checked").forEach(function (input) { titles.push(input.value); });
    state.authors[id] = { name: name, titles: titles };
    if (profile) state.authors[id].profileUrl = profile;
    renderAuthorPicker();
    renderAuthorEditor();
    syncAuthorsJson();
    if (state.primaryAuthors.indexOf(id) === -1 && state.coAuthors.indexOf(id) === -1) state.primaryAuthors.push(id);
    renderAuthorLists();
    syncJsonFromForm();
    markDirty();
    message("editor-message", t("admin.msg.authorRegistered", "著者をローカルに登録しました。authors.json を提案すると公開されます。"));
  }

  function renderAuthorEditor() {
    var box = $("author-editor-list");
    box.replaceChildren();
    Object.keys(state.authors).sort().forEach(function (id) {
      var row = document.createElement("div");
      row.className = "admin-author-editor-row";
      var fields = document.createElement("div");
      fields.className = "admin-form-grid";
      var idLabel = document.createElement("label");
      idLabel.textContent = t("admin.field.authorId", "著者ID");
      var idInput = document.createElement("input");
      idInput.value = id;
      idLabel.appendChild(idInput);
      var nameLabel = document.createElement("label");
      nameLabel.textContent = t("admin.field.name", "表示名");
      var nameInput = document.createElement("input");
      nameInput.value = state.authors[id].name || "";
      nameLabel.appendChild(nameInput);
      var profileLabel = document.createElement("label");
      profileLabel.textContent = t("admin.field.profileUrl", "プロフィールURL");
      var profileInput = document.createElement("input");
      profileInput.type = "url";
      profileInput.value = state.authors[id].profileUrl || "";
      profileLabel.appendChild(profileInput);
      fields.appendChild(idLabel);
      fields.appendChild(nameLabel);
      fields.appendChild(profileLabel);
      row.appendChild(fields);

      var titleBox = document.createElement("div");
      titleBox.className = "admin-title-options";
      TITLES.forEach(function (title) {
        var label = document.createElement("label");
        var input = document.createElement("input");
        input.type = "checkbox";
        input.value = title;
        input.checked = (state.authors[id].titles || []).indexOf(title) !== -1;
        input.addEventListener("change", function () {
          var titles = state.authors[id].titles || [];
          if (input.checked && titles.indexOf(title) === -1) titles.push(title);
          if (!input.checked) titles = titles.filter(function (item) { return item !== title; });
          state.authors[id].titles = titles;
          refreshBadges();
          syncAuthorsJson();
          markDirty();
        });
        label.appendChild(input);
        label.appendChild(document.createTextNode(" " + titleLabel(title)));
        titleBox.appendChild(label);
      });
      row.appendChild(titleBox);

      var badgeBox = document.createElement("div");
      badgeBox.className = "admin-title-badges";
      function refreshBadges() {
        badgeBox.replaceChildren();
        (state.authors[id].titles || []).forEach(function (title) { badgeBox.appendChild(titleBadge(title)); });
      }
      refreshBadges();
      row.appendChild(badgeBox);

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn";
      remove.textContent = t("admin.remove", "削除");
      remove.addEventListener("click", function () {
        delete state.authors[id];
        state.primaryAuthors = state.primaryAuthors.filter(function (item) { return item !== id; });
        state.coAuthors = state.coAuthors.filter(function (item) { return item !== id; });
        renderAuthorPicker();
        renderAuthorLists();
        renderAuthorEditor();
        syncAuthorsJson();
        markDirty();
      });
      row.appendChild(remove);

      nameInput.addEventListener("input", function () {
        state.authors[id].name = nameInput.value;
        syncAuthorsJson();
        markDirty();
      });
      profileInput.addEventListener("input", function () {
        var value = profileInput.value.trim();
        if (value && !/^https:\/\//.test(value)) return;
        if (value) state.authors[id].profileUrl = value;
        else delete state.authors[id].profileUrl;
        syncAuthorsJson();
        markDirty();
      });
      idInput.addEventListener("change", function () {
        var next = idInput.value.trim();
        if (next === id) return;
        if (!AUTHOR_RE.test(next) || state.authors[next]) {
          idInput.value = id;
          message("authors-message", t("admin.msg.authorIdConflict", "著者IDが不正か、すでに存在します。"), true);
          return;
        }
        state.authors[next] = state.authors[id];
        delete state.authors[id];
        state.primaryAuthors = state.primaryAuthors.map(function (item) { return item === id ? next : item; });
        state.coAuthors = state.coAuthors.map(function (item) { return item === id ? next : item; });
        renderAuthorPicker();
        renderAuthorLists();
        renderAuthorEditor();
        syncAuthorsJson();
        markDirty();
      });
      box.appendChild(row);
    });
  }

  function syncAuthorsJson() {
    if (document.activeElement === $("authors")) return;
    $("authors").value = JSON.stringify({ authors: state.authors }, null, 2) + "\n";
  }

  function applyAuthorsJson() {
    try {
      var data = parseJson($("authors").value, "authors.json");
      if (!data || typeof data !== "object" || !data.authors || typeof data.authors !== "object") throw new Error(t("admin.msg.authorsObject", "authors オブジェクトが必要です。"));
      state.authors = data.authors;
      renderAuthorPicker();
      renderAuthorLists();
      renderAuthorEditor();
      markDirty();
    } catch (error) {
      message("authors-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
    }
  }

  function imageAlt(image, lang) {
    return (image.alt && (image.alt[lang] || image.alt.ja || image.alt.en)) || "";
  }

  function renderImages() {
    var list = $("image-list");
    list.replaceChildren();
    if (!state.articleImages.length) {
      var empty = document.createElement("li");
      empty.className = "muted";
      empty.textContent = t("admin.none", "なし");
      list.appendChild(empty);
      return;
    }
    state.articleImages.forEach(function (image, index) {
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.textContent = image.path;
      var insert = document.createElement("button");
      insert.type = "button";
      insert.textContent = t("admin.insertIntoBody", "本文へ挿入");
      insert.addEventListener("click", function () {
        var lang = document.documentElement.lang === "en" ? "en" : "ja";
        insertAtCursor("![" + imageAlt(image, lang) + "](" + image.path + ")", "");
        markDirty();
      });
      var remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.addEventListener("click", function () {
        state.articleImages.splice(index, 1);
        state.pendingImages = state.pendingImages.filter(function (item) { return item.path !== image.path; });
        renderImages();
        syncJsonFromForm();
        markDirty();
      });
      li.appendChild(label);
      li.appendChild(insert);
      li.appendChild(remove);
      list.appendChild(li);
    });
  }

  async function addImage(file) {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error(t("admin.msg.imageType", "対応していない画像形式です。"));
    if (file.size > 1024 * 1024) throw new Error(t("admin.msg.imageTooLarge", "画像サイズが上限を超えています。"));
    var name = file.name.replace(/[^A-Za-z0-9._-]/g, "-");
    var path = "images/" + name;
    if (state.articleImages.some(function (image) { return image.path === path; })) throw new Error(t("admin.msg.imageExists", "同じ画像がすでに追加されています。"));
    var base64 = await fileToBase64(file);
    state.pendingImages.push({ path: path, base64: base64, type: file.type });
    state.articleImages.push({
      path: path,
      alt: { ja: $("image-alt-ja").value, en: $("image-alt-en").value },
      caption: { ja: $("image-caption-ja").value, en: $("image-caption-en").value },
    });
    renderImages();
    syncJsonFromForm();
    markDirty();
    message("editor-message", t("admin.imageAdded", "画像を追加しました。"));
  }

  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result).split(",")[1]); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(file);
    });
  }

  function readMetaFromForm() {
    var language = $("language").value;
    var meta = {
      slug: $("slug").value.trim(),
      language: language,
      title: {},
      summary: {},
      authors: state.primaryAuthors.slice(),
      coAuthors: state.coAuthors.slice(),
      publishedAt: $("published-at").value,
      categories: splitList($("categories").value),
      tags: splitList($("tags").value),
      body: {},
      images: state.articleImages.slice(),
    };
    meta.body[language] = "body." + language + ".md";
    var titleJa = $("title-ja").value.trim();
    var titleEn = $("title-en").value.trim();
    var summaryJa = $("summary-ja").value.trim();
    var summaryEn = $("summary-en").value.trim();
    if (titleJa) meta.title.ja = titleJa;
    if (titleEn) meta.title.en = titleEn;
    if (summaryJa) meta.summary.ja = summaryJa;
    if (summaryEn) meta.summary.en = summaryEn;
    if ($("updated-at").value) meta.updatedAt = $("updated-at").value;
    if ($("article-profile").value.trim()) meta.profileUrl = $("article-profile").value.trim();
    var translations = {};
    if ($("translation-ja").value.trim()) translations.ja = $("translation-ja").value.trim();
    if ($("translation-en").value.trim()) translations.en = $("translation-en").value.trim();
    if (Object.keys(translations).length) meta.translations = translations;
    if ($("draft-flag").checked) meta.draft = true;
    return meta;
  }

  function setAuthorLists(meta) {
    state.primaryAuthors = Array.isArray(meta.authors) ? meta.authors.slice() : [];
    state.coAuthors = Array.isArray(meta.coAuthors) ? meta.coAuthors.slice() : [];
  }

  function writeMetaFields(meta) {
    $("slug").value = meta.slug || "";
    $("language").value = meta.language || "ja";
    $("title-ja").value = (meta.title && meta.title.ja) || "";
    $("title-en").value = (meta.title && meta.title.en) || "";
    $("summary-ja").value = (meta.summary && meta.summary.ja) || "";
    $("summary-en").value = (meta.summary && meta.summary.en) || "";
    $("published-at").value = meta.publishedAt || today();
    $("updated-at").value = meta.updatedAt || "";
    $("categories").value = joinList(meta.categories);
    $("tags").value = joinList(meta.tags);
    $("translation-ja").value = (meta.translations && meta.translations.ja) || "";
    $("translation-en").value = (meta.translations && meta.translations.en) || "";
    $("article-profile").value = meta.profileUrl || "";
    $("draft-flag").checked = meta.draft === true;
    setAuthorLists(meta);
    state.articleImages = Array.isArray(meta.images) ? clone(meta.images) : [];
    renderAuthorLists();
    renderImages();
  }

  function writeEditor(meta, markdown) {
    writeMetaFields(meta);
    $("markdown").value = markdown || "";
    syncJsonFromForm(true);
  }

  function syncJsonFromForm(force) {
    if (!force && document.activeElement === $("metadata")) return;
    var meta = readMetaFromForm();
    $("metadata").value = JSON.stringify(meta, null, 2) + "\n";
  }

  function applyJson() {
    try {
      var meta = parseJson($("metadata").value, "article.json");
      if (!meta || typeof meta !== "object" || Array.isArray(meta)) throw new Error(t("admin.msg.articleObject", "article.json はオブジェクトである必要があります。"));
      writeMetaFields(meta);
      markDirty();
    } catch (error) {
      message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
    }
  }

  function insertAtCursor(text, selectedText) {
    var area = $("markdown");
    var start = area.selectionStart;
    var end = area.selectionEnd;
    var selected = area.value.slice(start, end) || selectedText || "";
    var value = text.replace("$SELECTED", selected);
    area.value = area.value.slice(0, start) + value + area.value.slice(end);
    area.selectionStart = area.selectionEnd = start + value.length;
    area.dispatchEvent(new Event("input"));
  }

  function markdownAction(action) {
    if (action === "heading") {
      var area = $("markdown");
      var start = area.value.lastIndexOf("\n", area.selectionStart - 1) + 1;
      area.value = area.value.slice(0, start) + "## " + area.value.slice(start);
      area.selectionStart = area.selectionEnd = start + 3;
      area.dispatchEvent(new Event("input"));
      return;
    }
    if (action === "bold") return insertAtCursor("**$SELECTED**", "text");
    if (action === "link") return insertAtCursor("[$SELECTED](https://)", "text");
    if (action === "quote") return insertAtCursor("> $SELECTED", "quote");
    if (action === "code") return insertAtCursor("```\n$SELECTED\n```", "code");
    if (action === "table") return insertAtCursor("| A | B |\n| --- | --- |\n| 1 | 2 |", "");
  }

  function snapshot() {
    return JSON.stringify({
      meta: $("metadata").value,
      markdown: $("markdown").value,
      authors: $("authors").value,
    });
  }

  function markDirty() {
    state.dirty = snapshot() !== state.snapshot;
  }

  function resetSnapshot() {
    state.snapshot = snapshot();
    state.dirty = false;
  }

  function setProposalBusy(value) {
    state.busy = value;
    ["propose", "propose-authors"].forEach(function (id) {
      var button = $(id);
      if (!button) return;
      button.disabled = value;
      button.setAttribute("aria-busy", String(value));
    });
  }

  function renderArticleList() {
    var list = $("article-list");
    list.replaceChildren();
    if (!state.articles.length) {
      var empty = document.createElement("li");
      empty.className = "muted";
      empty.textContent = t("journal.empty", "まだ記事はありません。");
      list.appendChild(empty);
      return;
    }
    state.articles.forEach(function (item) {
      var li = document.createElement("li");
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = articleTitle(item);
      var status = document.createElement("span");
      status.className = "tag tag-neutral";
      status.textContent = item.article && item.article.draft ? t("admin.status.draft", "下書き") : t("admin.status.published", "公開中");
      button.appendChild(document.createTextNode(" "));
      button.appendChild(status);
      var lang = document.createElement("span");
      lang.className = "tag tag-neutral";
      lang.textContent = (item.article && item.article.language || "ja").toUpperCase();
      button.appendChild(document.createTextNode(" "));
      button.appendChild(lang);
      button.addEventListener("click", function () {
        selectArticle(item.slug).catch(function (error) { message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true); });
      });
      li.appendChild(button);
      list.appendChild(li);
    });
  }

  function articleTitle(item) {
    var article = item.article || {};
    var title = article.title || {};
    return title[article.language] || title.ja || title.en || item.slug;
  }

  async function loadArticles() {
    var data = await api("articles");
    state.articles = data.articles || [];
    renderArticleList();
  }

  async function loadAuthors() {
    try {
      var file = await api("authors");
      state.authorsOriginal = { text: file.content, obj: parseJson(file.content, "authors.json").authors, sha: file.sha };
      state.authors = clone(state.authorsOriginal.obj);
      $("authors").value = file.content;
    } catch (error) {
      if (/not found/i.test(error.message)) {
        state.authors = {};
        state.authorsOriginal = { text: null, obj: null, sha: null };
        $("authors").value = JSON.stringify({ authors: {} }, null, 2) + "\n";
        message("authors-message", t("admin.msg.authorsMissing", "authors.json はまだ main にありません。提案で新規作成されます。"));
      } else {
        throw error;
      }
    }
    renderAuthorPicker();
    renderAuthorLists();
    renderAuthorEditor();
  }

  async function selectArticle(slug) {
    if (state.dirty && !confirm(t("admin.confirm.discard", "未保存の変更があります。破棄しますか？"))) return;
    var data = await api("articles/" + encodeURIComponent(slug));
    var articleFile = data.files.find(function (file) { return /\/article\.json$/.test(file.path) && typeof file.content === "string"; });
    var bodyFile = data.files.find(function (file) { return /\/body\.(ja|en)\.md$/.test(file.path) && typeof file.content === "string"; });
    if (!articleFile) throw new Error(t("admin.msg.articleMissing", "article.json が見つかりません。"));
    var meta = parseJson(articleFile.content, "article.json");
    state.current = {
      slug: slug,
      language: meta.language || "ja",
      articleSha: articleFile.sha,
      bodySha: bodyFile ? bodyFile.sha : null,
      bodyPath: bodyFile ? bodyFile.path : null,
    };
    state.original = {
      metaText: articleFile.content,
      metaObj: clone(meta),
      markdown: bodyFile ? bodyFile.content : "",
      articleSha: articleFile.sha,
      bodySha: bodyFile ? bodyFile.sha : null,
    };
    state.pendingImages = [];
    writeEditor(meta, bodyFile ? bodyFile.content : "");
    $("editor-state").textContent = meta.draft ? t("admin.status.draft", "下書き") : t("admin.status.published", "公開中");
    $("language").disabled = true;
    $("language-note").hidden = false;
    showView("editor");
    resetSnapshot();
  }

  function newArticle() {
    if (state.dirty && !confirm(t("admin.confirm.discard", "未保存の変更があります。破棄しますか？"))) return;
    var meta = {
      slug: "",
      language: "ja",
      title: {},
      summary: {},
      authors: [],
      coAuthors: [],
      publishedAt: today(),
      categories: [],
      tags: [],
      body: { ja: "body.ja.md" },
      images: [],
    };
    state.current = null;
    state.original = { metaText: "", metaObj: null, markdown: "", articleSha: null, bodySha: null };
    state.pendingImages = [];
    writeEditor(meta, "");
    $("editor-state").textContent = t("admin.status.new", "新規");
    $("language").disabled = false;
    $("language-note").hidden = true;
    showView("editor");
    resetSnapshot();
  }

  function loadDrafts() {
    try { state.drafts = JSON.parse(localStorage.getItem(DRAFTS_KEY) || "{}"); } catch (error) { state.drafts = {}; }
    renderDraftList();
  }

  function persistDrafts() {
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(state.drafts));
      return true;
    } catch (error) {
      return false;
    }
  }

  function saveDraft(silent) {
    var id = (state.current && state.current.slug) || $("slug").value.trim() || "draft-" + Date.now();
    var previous = state.drafts[id];
    state.drafts[id] = {
      id: id,
      slug: $("slug").value.trim(),
      isNew: !state.current,
      language: $("language").value,
      savedAt: new Date().toISOString(),
      metaText: $("metadata").value,
      markdown: $("markdown").value,
      authorsText: $("authors").value,
      articleSha: state.current ? state.current.articleSha : null,
      bodySha: state.current ? state.current.bodySha : null,
      authorsSha: state.authorsOriginal.sha,
      originalMetaText: state.original.metaText,
      originalMetaObj: state.original.metaObj,
      originalMarkdown: state.original.markdown,
      originalAuthorsText: state.authorsOriginal.text,
      originalAuthorsObj: state.authorsOriginal.obj,
      pendingImages: state.pendingImages,
    };
    if (!persistDrafts()) {
      if (previous) state.drafts[id] = previous;
      else delete state.drafts[id];
      markDirty();
      message("editor-message", t("admin.msg.draftStorage", "下書きを保存できませんでした。未保存のままです。ファイルへ書き出してください。"), true);
      return false;
    }
    renderDraftList();
    resetSnapshot();
    if (!silent) message("editor-message", t("admin.draftSaved", "下書きを保存しました。"));
    return true;
  }

  function renderDraftList() {
    var list = $("draft-list");
    list.replaceChildren();
    var ids = Object.keys(state.drafts).sort();
    if (!ids.length) {
      var empty = document.createElement("li");
      empty.className = "muted";
      empty.textContent = t("admin.noDraft", "保存した下書きはありません。");
      list.appendChild(empty);
      return;
    }
    ids.forEach(function (id) {
      var draft = state.drafts[id];
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.textContent = id + " · " + draft.savedAt + " · " + t("admin.draftBase", "基準") + " " + String(draft.articleSha || "new").slice(0, 7);
      var load = document.createElement("button");
      load.type = "button"; load.textContent = t("admin.load", "読み込む");
      load.addEventListener("click", function () { loadDraft(id); });
      var exportButton = document.createElement("button");
      exportButton.type = "button"; exportButton.textContent = t("admin.export", "書き出す");
      exportButton.addEventListener("click", function () { exportDraft(id); });
      var remove = document.createElement("button");
      remove.type = "button"; remove.textContent = "×";
      remove.addEventListener("click", function () {
        delete state.drafts[id];
        persistDrafts();
        renderDraftList();
      });
      li.appendChild(label); li.appendChild(load); li.appendChild(exportButton); li.appendChild(remove);
      list.appendChild(li);
    });
  }

  function loadDraft(id) {
    if (state.dirty && !confirm(t("admin.confirm.loadDraft", "未保存の変更があります。下書きを読み込みますか？"))) return;
    var draft = state.drafts[id];
    if (!draft) return;
    var meta = parseJson(draft.metaText, "article.json");
    writeEditor(meta, draft.markdown);
    $("authors").value = draft.authorsText || "";
    try {
      state.authors = draft.authorsText ? parseJson(draft.authorsText, "authors.json").authors : {};
    } catch (error) {
      state.authors = {};
    }
    state.authorsOriginal = {
      text: draft.originalAuthorsText,
      obj: draft.originalAuthorsObj,
      sha: draft.authorsSha,
    };
    var isNew = draft.isNew !== undefined ? draft.isNew === true : !draft.articleSha;
    state.current = isNew
      ? null
      : (draft.slug ? { slug: draft.slug, language: draft.language || meta.language || "ja", articleSha: draft.articleSha, bodySha: draft.bodySha } : null);
    state.original = {
      metaText: draft.originalMetaText || "",
      metaObj: draft.originalMetaObj || null,
      markdown: draft.originalMarkdown || "",
      articleSha: isNew ? null : draft.articleSha,
      bodySha: isNew ? null : draft.bodySha,
    };
    state.pendingImages = Array.isArray(draft.pendingImages) ? draft.pendingImages : [];
    renderAuthorPicker();
    renderAuthorLists();
    renderAuthorEditor();
    renderImages();
    $("language").disabled = !isNew;
    $("language-note").hidden = isNew;
    $("editor-state").textContent = isNew
      ? t("admin.status.new", "新規")
      : (meta.draft ? t("admin.status.draft", "下書き") : t("admin.status.published", "公開中"));
    showView("editor");
    resetSnapshot();
    message("editor-message", t("admin.msg.draftLoaded", "下書きを読み込みました。保存時の基準 SHA を競合検出に使用します。"));
  }

  function exportDraft(id) {
    var draft = state.drafts[id];
    var blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "w2in-journal-" + id + ".json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importDraft(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var draft = JSON.parse(String(reader.result));
        draft.id = draft.id || "imported-" + Date.now();
        while (state.drafts[draft.id]) draft.id = draft.id + "-copy";
        state.drafts[draft.id] = draft;
        persistDrafts();
        renderDraftList();
      } catch (error) {
        message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
      }
    };
    reader.readAsText(file);
  }

  function proposalMessage(box, text, error) {
    message(box, text, error);
  }

  async function proposeArticle() {
    if (state.busy) return;
    var meta;
    try {
      meta = readMetaFromForm();
    } catch (error) {
      message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
      return;
    }
    if (!SLUG_RE.test(meta.slug)) {
      message("editor-message", t("admin.msg.slugInvalid", "Slug が不正です。"), true);
      return;
    }
    if (state.current && state.current.slug !== meta.slug) {
      message("editor-message", t("admin.slugChange", "既存記事の Slug は変更できません。新規記事として作成してください。"), true);
      return;
    }
    if (state.current && state.current.language && meta.language !== state.current.language) {
      message("editor-message", t("admin.languageFixed", "既存記事の記事言語は変更できません。"), true);
      return;
    }
    if (!meta.authors.length) {
      message("editor-message", t("admin.msg.authorRequired", "主著者が1名以上必要です。"), true);
      return;
    }
    var metaText = JSON.stringify(meta, null, 2) + "\n";
    var markdown = $("markdown").value;
    var articleChanged = !state.current || !sameJson(normalizeMeta(meta), normalizeMeta(state.original.metaObj));
    var markdownChanged = !state.current || markdown !== state.original.markdown;
    var imagesChanged = state.pendingImages.length > 0;
    var authorsChanged = !sameJson(state.authors, state.authorsOriginal.obj);
    var changes = [];
    if (articleChanged) changes.push({ path: "journal/articles/" + meta.slug + "/article.json", content: metaText, expectedSha: state.current ? state.current.articleSha : null });
    if (markdownChanged) changes.push({ path: "journal/articles/" + meta.slug + "/body." + meta.language + ".md", content: markdown, expectedSha: state.current ? state.current.bodySha : null });
    state.pendingImages.forEach(function (image) {
      changes.push({ path: "journal/articles/" + meta.slug + "/" + image.path, contentBase64: image.base64, expectedSha: null });
    });
    if (authorsChanged) changes.push({ path: "journal/authors.json", content: JSON.stringify({ authors: state.authors }, null, 2) + "\n", expectedSha: state.authorsOriginal.sha });
    if (!changes.length) {
      message("editor-message", t("admin.noChanges", "提案する変更がありません。"));
      return;
    }
    var title = meta.title[meta.language] || meta.title.ja || meta.title.en || meta.slug;
    setProposalBusy(true);
    try {
      var result = await api("proposals", { method: "POST", body: JSON.stringify({ title: title, changes: changes }) });
      message("editor-message", t("admin.proposalCreated", "Pull Request を作成しました。") + " " + (result.pullRequest ? result.pullRequest.url : ""));
      resetSnapshot();
    } catch (error) {
      if (error.paths) {
        var saved = saveDraft(true);
        message("editor-message", t("admin.conflict", "競合: 読み込み後に main が変更されました。下書きは保持されています。再読込するか手動で統合してください。") + " " + error.paths.join(", ") + (saved ? "" : " " + t("admin.msg.draftStorage", "下書きを保存できませんでした。未保存のままです。ファイルへ書き出してください。")), true);
      } else {
        message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
      }
    } finally {
      setProposalBusy(false);
    }
  }

  async function proposeAuthorsOnly() {
    if (state.busy) return;
    if (sameJson(state.authors, state.authorsOriginal.obj)) {
      message("authors-message", t("admin.noChanges", "提案する変更がありません。"));
      return;
    }
    var content = JSON.stringify({ authors: state.authors }, null, 2) + "\n";
    setProposalBusy(true);
    try {
      var result = await api("proposals", {
        method: "POST",
        body: JSON.stringify({
          title: "Authors update",
          changes: [{ path: "journal/authors.json", content: content, expectedSha: state.authorsOriginal.sha }],
        }),
      });
      message("authors-message", t("admin.proposalCreated", "Pull Request を作成しました。") + " " + (result.pullRequest ? result.pullRequest.url : ""));
    } catch (error) {
      if (error.paths) {
        message("authors-message", t("admin.conflict", "競合: 読み込み後に main が変更されました。") + " " + error.paths.join(", "), true);
      } else {
        message("authors-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
      }
    } finally {
      setProposalBusy(false);
    }
  }

  function showPreview() {
    $("preview-pane").innerHTML = renderMarkdown($("markdown").value);
  }

  function refreshDynamicText() {
    renderArticleList();
    renderAuthorPicker();
    renderAuthorLists();
    renderAuthorEditor();
    renderNewAuthorTitles();
    renderImages();
    renderDraftList();
    var draft = false;
    try { draft = JSON.parse($("metadata").value).draft === true; } catch (error) { /* ignore */ }
    $("editor-state").textContent = state.current
      ? (draft ? t("admin.status.draft", "下書き") : t("admin.status.published", "公開中"))
      : t("admin.status.new", "新規");
  }

  function showDiff() {
    var meta = $("metadata").value;
    var parts = ["--- article.json ---"].concat(diffLines(state.original.metaText, meta));
    parts.push("", "--- body." + $("language").value + ".md ---", diffLines(state.original.markdown, $("markdown").value));
    if (!sameJson(state.authors, state.authorsOriginal.obj)) {
      parts.push("", "--- journal/authors.json ---", diffLines(state.authorsOriginal.text || "", $("authors").value));
    }
    $("diff-pane").textContent = parts.join("\n");
  }

  function diffLines(before, after) {
    var a = String(before || "").split("\n");
    var b = String(after || "").split("\n");
    if (a.length * b.length > 4000000) return ["(diff too large)"];
    var table = Array.from({ length: a.length + 1 }, function () { return new Array(b.length + 1).fill(0); });
    for (var i = a.length - 1; i >= 0; i -= 1) {
      for (var j = b.length - 1; j >= 0; j -= 1) {
        table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      }
    }
    var out = [];
    var x = 0;
    var y = 0;
    while (x < a.length && y < b.length) {
      if (a[x] === b[y]) { out.push("  " + a[x]); x += 1; y += 1; }
      else if (table[x + 1][y] >= table[x][y + 1]) { out.push("- " + a[x]); x += 1; }
      else { out.push("+ " + b[y]); y += 1; }
    }
    while (x < a.length) { out.push("- " + a[x]); x += 1; }
    while (y < b.length) { out.push("+ " + b[y]); y += 1; }
    return out;
  }

  function escapeHtml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function safeLink(value) {
    return /^(https?:\/\/|mailto:|\/|\.{0,2}\/)/i.test(value) && !/^javascript:/i.test(value);
  }

  function inlineMarkdown(text) {
    var code = [];
    var value = text.replace(/`([^`]+)`/g, function (_, inner) {
      code.push(inner);
      return "\u0000CODE" + (code.length - 1) + "\u0000";
    });
    value = value.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, src) {
      if (/^(images|assets)\//.test(src) && src.indexOf("..") === -1) return '<img src="' + src + '" alt="' + alt + '" loading="lazy">';
      return "[" + alt + "]";
    });
    value = value.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (whole, label, href) {
      return safeLink(href) ? '<a href="' + href + '" rel="noopener noreferrer">' + label + "</a>" : whole;
    });
    value = value.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    value = value.replace(/\u0000CODE(\d+)\u0000/g, function (_, index) { return "<code>" + code[Number(index)] + "</code>"; });
    return value;
  }

  function renderMarkdown(source) {
    var lines = escapeHtml(source).split("\n");
    var out = [];
    var inCode = false;
    var code = [];
    var list = null;
    function closeList() { if (list) { out.push("</" + list + ">"); list = null; } }
    for (var index = 0; index < lines.length; index += 1) {
      var line = lines[index];
      if (/^```/.test(line)) {
        if (inCode) { out.push("<pre><code>" + code.join("\n") + "</code></pre>"); code = []; inCode = false; }
        else { closeList(); inCode = true; }
        continue;
      }
      if (inCode) { code.push(line); continue; }
      if (!line.trim()) { closeList(); continue; }
      var match;
      if (index + 1 < lines.length && line.indexOf("|") !== -1 && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[index + 1])) {
        closeList();
        var cells = function (row) {
          return row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (cell) { return cell.trim(); });
        };
        var headers = cells(line);
        var rows = [];
        var cursor = index + 2;
        while (cursor < lines.length && lines[cursor].indexOf("|") !== -1 && lines[cursor].trim()) {
          rows.push(cells(lines[cursor]));
          cursor += 1;
        }
        out.push("<table><thead><tr>" + headers.map(function (cell) { return "<th>" + inlineMarkdown(cell) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.map(function (row) {
          return "<tr>" + row.map(function (cell) { return "<td>" + inlineMarkdown(cell) + "</td>"; }).join("") + "</tr>";
        }).join("") + "</tbody></table>");
        index = cursor - 1;
        continue;
      }
      if ((match = line.match(/^(#{1,6})\s+(.*)$/))) {
        closeList();
        var level = Math.min(match[1].length + 1, 6);
        out.push("<h" + level + ">" + inlineMarkdown(match[2]) + "</h" + level + ">");
        continue;
      }
      if ((match = line.match(/^\s*[-*]\s+(.*)$/))) {
        if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; }
        out.push("<li>" + inlineMarkdown(match[1]) + "</li>");
        continue;
      }
      if ((match = line.match(/^\s*\d+\.\s+(.*)$/))) {
        if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; }
        out.push("<li>" + inlineMarkdown(match[1]) + "</li>");
        continue;
      }
      if ((match = line.match(/^&gt;\s?(.*)$/))) {
        closeList();
        out.push("<blockquote>" + inlineMarkdown(match[1]) + "</blockquote>");
        continue;
      }
      closeList();
      out.push("<p>" + inlineMarkdown(line) + "</p>");
    }
    if (inCode) out.push("<pre><code>" + code.join("\n") + "</code></pre>");
    closeList();
    return out.join("\n");
  }

  function bind() {
    document.querySelectorAll(".admin-tab").forEach(function (button) {
      button.addEventListener("click", function () { showView(button.getAttribute("data-view")); });
    });
    window.addEventListener("site:langchange", refreshDynamicText);
    $("theme-toggle").addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next);
      try { localStorage.setItem("w2in.theme", next); } catch (error) { /* ignore */ }
    });
    $("new-article").addEventListener("click", newArticle);
    $("slug-from-title").addEventListener("click", function () {
      var slug = slugify($("title-ja").value || $("title-en").value);
      if (!slug) { message("editor-message", t("admin.msg.slugGenerate", "ASCII の Slug を生成できません。手動で入力してください。"), true); return; }
      $("slug").value = slug;
      syncJsonFromForm();
      markDirty();
    });
    $("add-primary").addEventListener("click", function () { addAuthor("primary"); });
    $("add-coauthor").addEventListener("click", function () { addAuthor("co"); });
    $("register-author").addEventListener("click", registerAuthor);
    document.querySelectorAll("[data-md]").forEach(function (button) {
      button.addEventListener("click", function () { markdownAction(button.getAttribute("data-md")); });
    });
    $("preview").addEventListener("click", showPreview);
    $("show-diff").addEventListener("click", showDiff);
    $("save-draft").addEventListener("click", function () { saveDraft(false); });
    $("propose").addEventListener("click", proposeArticle);
    $("apply-json").addEventListener("click", applyJson);
    $("apply-authors-json").addEventListener("click", applyAuthorsJson);
    $("propose-authors").addEventListener("click", proposeAuthorsOnly);
    $("reset-authors").addEventListener("click", function () { loadAuthors().catch(function (error) { message("authors-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true); }); });
    $("add-author-row").addEventListener("click", function () {
      var index = 1;
      var id = "new-author";
      while (state.authors[id]) { index += 1; id = "new-author-" + index; }
      state.authors[id] = { name: "", titles: [] };
      renderAuthorPicker();
      renderAuthorEditor();
      syncAuthorsJson();
      markDirty();
    });
    $("image-file").addEventListener("change", function (event) {
      if (event.target.files[0]) addImage(event.target.files[0]).catch(function (error) { message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true); });
      event.target.value = "";
    });
    $("import-draft").addEventListener("change", function (event) {
      if (event.target.files[0]) importDraft(event.target.files[0]);
      event.target.value = "";
    });
    ["title-ja", "title-en", "summary-ja", "summary-en", "slug", "language", "published-at", "updated-at", "categories", "tags", "translation-ja", "translation-en", "article-profile", "draft-flag"].forEach(function (id) {
      $(id).addEventListener("input", function () { syncJsonFromForm(); markDirty(); });
      $(id).addEventListener("change", function () { syncJsonFromForm(); markDirty(); });
    });
    $("markdown").addEventListener("input", markDirty);
    $("authors").addEventListener("input", markDirty);
    window.addEventListener("beforeunload", function (event) {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  async function init() {
    applyTheme();
    bind();
    renderNewAuthorTitles();
    loadDrafts();
    markDirty();
    try {
      state.session = await api("session");
      $("session").textContent = state.session.publicName || "";
    } catch (error) {
      $("session").textContent = t("admin.accessRequired", "Cloudflare Access が必要です。");
      return;
    }
    if (!state.session.githubConfigured) {
      $("config-warning").hidden = false;
      return;
    }
    try {
      await Promise.all([loadArticles(), loadAuthors()]);
    } catch (error) {
      message("editor-message", t("admin.msg.errorPrefix", "エラー") + ": " + error.message, true);
    }
    resetSnapshot();
  }

  init();
})();
