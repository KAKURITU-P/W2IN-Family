(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var API = "api/";
  var state = {
    session: null,
    articles: [],
    current: null,
    original: { metadata: "", markdown: "", authors: "" },
    pendingImages: [],
    authorsSha: null,
    draftKey: "w2in.journal.draft",
  };

  function t(key, fallback) {
    return window.SiteI18n ? window.SiteI18n.t(key, fallback) : fallback;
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

  function message(text, isError) {
    var box = $("proposal-result");
    box.hidden = false;
    box.textContent = text;
    box.classList.toggle("is-error", Boolean(isError));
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

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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
      if (/^(images|assets)\//.test(src) && !src.includes("..")) {
        return '<img src="' + src + '" alt="' + alt + '" loading="lazy">';
      }
      return "[" + alt + "]";
    });
    value = value.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (whole, label, href) {
      return safeLink(href) ? '<a href="' + href + '" rel="noopener noreferrer">' + label + "</a>" : whole;
    });
    value = value.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    value = value.replace(/\u0000CODE(\d+)\u0000/g, function (_, index) {
      return "<code>" + code[Number(index)] + "</code>";
    });
    return value;
  }

  function renderMarkdown(source) {
    var escaped = escapeHtml(source);
    var lines = escaped.split("\n");
    var out = [];
    var inCode = false;
    var code = [];
    var list = null;

    function closeList() {
      if (list) { out.push("</" + list + ">"); list = null; }
    }

    lines.forEach(function (line) {
      if (/^```/.test(line)) {
        if (inCode) {
          out.push("<pre><code>" + code.join("\n") + "</code></pre>");
          code = [];
          inCode = false;
        } else {
          closeList();
          inCode = true;
        }
        return;
      }
      if (inCode) { code.push(line); return; }
      if (!line.trim()) { closeList(); return; }

      var match;
      if ((match = line.match(/^(#{1,6})\s+(.*)$/))) {
        closeList();
        var level = Math.min(match[1].length + 1, 6);
        out.push("<h" + level + ">" + inlineMarkdown(match[2]) + "</h" + level + ">");
        return;
      }
      if ((match = line.match(/^\s*[-*]\s+(.*)$/))) {
        if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; }
        out.push("<li>" + inlineMarkdown(match[1]) + "</li>");
        return;
      }
      if ((match = line.match(/^\s*\d+\.\s+(.*)$/))) {
        if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; }
        out.push("<li>" + inlineMarkdown(match[1]) + "</li>");
        return;
      }
      if ((match = line.match(/^&gt;\s?(.*)$/))) {
        closeList();
        out.push("<blockquote>" + inlineMarkdown(match[1]) + "</blockquote>");
        return;
      }
      closeList();
      out.push("<p>" + inlineMarkdown(line) + "</p>");
    });
    if (inCode) out.push("<pre><code>" + code.join("\n") + "</code></pre>");
    closeList();
    return out.join("\n");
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

  function normalizedMetadata() {
    var metadata;
    try {
      metadata = JSON.parse($("metadata").value);
    } catch (error) {
      throw new Error(t("admin.invalidJson", "JSON が不正です。") + " " + error.message);
    }
    var slug = $("slug").value.trim();
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) {
      throw new Error(t("admin.invalidSlug", "Slug は小文字英数字とハイフンで入力してください。"));
    }
    var language = $("language").value;
    metadata.slug = slug;
    metadata.language = language;
    metadata.body = {};
    metadata.body[language] = "body." + language + ".md";
    return { metadata: metadata, text: JSON.stringify(metadata, null, 2) + "\n" };
  }

  function articleTitle(item) {
    var article = item.article || {};
    var title = article.title || {};
    var language = article.language;
    return title[language] || title.ja || title.en || item.slug;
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
      if (item.article && item.article.draft) {
        var tag = document.createElement("span");
        tag.className = "tag tag-neutral";
        tag.textContent = t("admin.draft", "下書き");
        button.appendChild(document.createTextNode(" "));
        button.appendChild(tag);
      }
      button.addEventListener("click", function () {
        selectArticle(item.slug).catch(function (error) { message(error.message, true); });
      });
      li.appendChild(button);
      list.appendChild(li);
    });
  }

  async function loadArticles() {
    var data = await api("articles");
    state.articles = data.articles || [];
    renderArticleList();
  }

  async function loadAuthors() {
    var file = await api("authors");
    $("authors").value = file.content;
    state.authorsSha = file.sha;
    state.original.authors = file.content;
  }

  function renderImages() {
    var list = $("image-list");
    list.replaceChildren();
    var images = [];
    try {
      var metadata = JSON.parse($("metadata").value);
      images = Array.isArray(metadata.images) ? metadata.images : [];
    } catch (error) {
      var invalid = document.createElement("li");
      invalid.textContent = t("admin.invalidJson", "JSON が不正です。");
      list.appendChild(invalid);
      return;
    }
    images.forEach(function (image, index) {
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.textContent = image.path || "(image)";
      var remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "remove " + (image.path || "image"));
      remove.addEventListener("click", function () {
        var metadata = JSON.parse($("metadata").value);
        metadata.images.splice(index, 1);
        $("metadata").value = JSON.stringify(metadata, null, 2) + "\n";
        state.pendingImages = state.pendingImages.filter(function (item) { return item.path !== image.path; });
        renderImages();
      });
      li.appendChild(label);
      li.appendChild(remove);
      list.appendChild(li);
    });
  }

  async function selectArticle(slug) {
    var data = await api("articles/" + encodeURIComponent(slug));
    var articleFile = data.files.find(function (file) { return /\/article\.json$/.test(file.path) && typeof file.content === "string"; });
    var bodyFile = data.files.find(function (file) { return /\/body\.(ja|en)\.md$/.test(file.path) && typeof file.content === "string"; });
    if (!articleFile) throw new Error("article.json was not found.");
    var metadata = {};
    try { metadata = JSON.parse(articleFile.content); } catch (error) { metadata = {}; }
    $("slug").value = slug;
    $("language").value = metadata.language || "ja";
    $("metadata").value = articleFile.content;
    $("markdown").value = bodyFile ? bodyFile.content : "";
    $("body-name").textContent = bodyFile ? bodyFile.path.split("/").pop() : "body." + (metadata.language || "ja") + ".md";
    $("editor-state").textContent = slug;
    state.current = { slug: slug, articlePath: articleFile.path, articleSha: articleFile.sha, bodyPath: bodyFile ? bodyFile.path : null, bodySha: bodyFile ? bodyFile.sha : null };
    state.original = { metadata: articleFile.content, markdown: bodyFile ? bodyFile.content : "", authors: $("authors").value };
    state.pendingImages = [];
    renderImages();
    $("preview-pane").replaceChildren();
    $("diff-pane").textContent = "";
  }

  function newArticle() {
    var today = new Date().toISOString().slice(0, 10);
    var metadata = {
      slug: "",
      language: "ja",
      title: { ja: "", en: "" },
      summary: { ja: "", en: "" },
      authors: [],
      publishedAt: today,
      body: { ja: "body.ja.md" },
      categories: [],
      tags: [],
      images: [],
    };
    $("slug").value = "";
    $("language").value = "ja";
    $("metadata").value = JSON.stringify(metadata, null, 2) + "\n";
    $("markdown").value = "";
    $("body-name").textContent = "body.ja.md";
    $("editor-state").textContent = t("admin.new", "新規");
    state.current = null;
    state.original = { metadata: "", markdown: "", authors: $("authors").value };
    state.pendingImages = [];
    renderImages();
  }

  function saveDraft() {
    var draft = {
      slug: $("slug").value,
      language: $("language").value,
      metadata: $("metadata").value,
      markdown: $("markdown").value,
      authors: $("authors").value,
      pendingImages: state.pendingImages,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(state.draftKey, JSON.stringify(draft));
    message(t("admin.draftSaved", "下書きを保存しました。"));
  }

  function loadDraft() {
    var raw = localStorage.getItem(state.draftKey);
    if (!raw) { message(t("admin.noDraft", "保存した下書きはありません。")); return; }
    applyDraft(JSON.parse(raw));
    message(t("admin.draftLoaded", "下書きを読み込みました。"));
  }

  function applyDraft(draft) {
    $("slug").value = draft.slug || "";
    $("language").value = draft.language || "ja";
    $("metadata").value = draft.metadata || "";
    $("markdown").value = draft.markdown || "";
    $("authors").value = draft.authors || $("authors").value;
    state.pendingImages = Array.isArray(draft.pendingImages) ? draft.pendingImages : [];
    $("body-name").textContent = "body." + $("language").value + ".md";
    renderImages();
  }

  function exportDraft() {
    var draft = {
      slug: $("slug").value,
      language: $("language").value,
      metadata: $("metadata").value,
      markdown: $("markdown").value,
      authors: $("authors").value,
      pendingImages: state.pendingImages,
      savedAt: new Date().toISOString(),
    };
    var blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "w2in-journal-draft.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importDraft(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        applyDraft(JSON.parse(String(reader.result)));
        message(t("admin.draftLoaded", "下書きを読み込みました。"));
      } catch (error) {
        message(error.message, true);
      }
    };
    reader.readAsText(file);
  }

  function showPreview() {
    $("preview-pane").innerHTML = renderMarkdown($("markdown").value);
  }

  function showDiff() {
    var metadata = $("metadata").value;
    try { metadata = normalizedMetadata().text; } catch (error) { /* show the raw text */ }
    var parts = ["--- article.json ---"].concat(diffLines(state.original.metadata, metadata));
    parts.push("", "--- " + $("body-name").textContent + " ---", diffLines(state.original.markdown, $("markdown").value));
    if ($("authors").value !== state.original.authors) {
      parts.push("", "--- journal/authors.json ---", diffLines(state.original.authors, $("authors").value));
    }
    $("diff-pane").textContent = parts.join("\n");
  }

  async function propose() {
    var normalized;
    try {
      normalized = normalizedMetadata();
    } catch (error) {
      message(error.message, true);
      return;
    }
    var slug = $("slug").value.trim();
    if (state.current && state.current.slug !== slug) {
      message(t("admin.slugChange", "既存記事の Slug は変更できません。新規記事として作成してください。"), true);
      return;
    }
    var language = $("language").value;
    var changes = [];
    if (!state.current || normalized.text !== state.original.metadata) {
      changes.push({ path: "journal/articles/" + slug + "/article.json", content: normalized.text, expectedSha: state.current ? state.current.articleSha : null });
    }
    if (!state.current || $("markdown").value !== state.original.markdown) {
      changes.push({ path: "journal/articles/" + slug + "/body." + language + ".md", content: $("markdown").value, expectedSha: state.current ? state.current.bodySha : null });
    }
    state.pendingImages.forEach(function (image) {
      changes.push({ path: "journal/articles/" + slug + "/" + image.path, contentBase64: image.base64, expectedSha: null });
    });
    if ($("authors").value !== state.original.authors) {
      changes.push({ path: "journal/authors.json", content: $("authors").value, expectedSha: state.authorsSha });
    }
    if (!changes.length) {
      message(t("admin.noChanges", "提案する変更がありません。"));
      return;
    }
    var metadata = normalized.metadata;
    var title = (metadata.title && (metadata.title[language] || metadata.title.ja || metadata.title.en)) || slug;
    try {
      var result = await api("proposals", { method: "POST", body: JSON.stringify({ title: title, changes: changes }) });
      message(t("admin.proposalCreated", "Pull Request を作成しました。") + " " + (result.pullRequest ? result.pullRequest.url : ""));
    } catch (error) {
      if (error.paths) {
        saveDraft();
        message(t("admin.conflict", "競合: 読み込み後に main が変更されました。下書きは保持されています。再読込するか手動で統合してください。") + " " + error.paths.join(", "), true);
      } else {
        message(error.message, true);
      }
    }
  }

  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result).split(",")[1]); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(file);
    });
  }

  async function addImage(file) {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error("Unsupported image type.");
    if (file.size > 1024 * 1024) throw new Error("Image is too large.");
    var name = file.name.replace(/[^A-Za-z0-9._-]/g, "-");
    var path = "images/" + name;
    var base64 = await fileToBase64(file);
    state.pendingImages.push({ path: path, base64: base64, type: file.type });
    var metadata = JSON.parse($("metadata").value);
    metadata.images = Array.isArray(metadata.images) ? metadata.images : [];
    if (!metadata.images.some(function (image) { return image.path === path; })) {
      metadata.images.push({ path: path, alt: { ja: $("image-alt-ja").value, en: $("image-alt-en").value } });
    }
    $("metadata").value = JSON.stringify(metadata, null, 2) + "\n";
    renderImages();
    message(t("admin.imageAdded", "画像を追加しました。"));
  }

  function bind() {
    $("new-article").addEventListener("click", newArticle);
    $("theme-toggle").addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next);
      try { localStorage.setItem("w2in.theme", next); } catch (error) { /* ignore */ }
    });
    $("preview").addEventListener("click", showPreview);
    $("show-diff").addEventListener("click", showDiff);
    $("save-draft").addEventListener("click", saveDraft);
    $("load-draft").addEventListener("click", loadDraft);
    $("export-draft").addEventListener("click", exportDraft);
    $("propose").addEventListener("click", propose);
    $("reload-authors").addEventListener("click", function () {
      loadAuthors().catch(function (error) { message(error.message, true); });
    });
    $("language").addEventListener("change", function () {
      $("body-name").textContent = "body." + $("language").value + ".md";
    });
    $("import-draft").addEventListener("change", function (event) {
      if (event.target.files[0]) importDraft(event.target.files[0]);
      event.target.value = "";
    });
    $("image-file").addEventListener("change", function (event) {
      if (event.target.files[0]) {
        addImage(event.target.files[0]).catch(function (error) { message(error.message, true); });
      }
      event.target.value = "";
    });
  }

  async function init() {
    applyTheme();
    bind();
    renderImages();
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
      await loadArticles();
      await loadAuthors();
    } catch (error) {
      message(error.message, true);
    }
  }

  init();
})();
