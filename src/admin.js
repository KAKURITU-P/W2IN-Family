import { accessConfigured, isAllowedAdminEmail, verifyAccessJwt } from "./access.js";
import { createProposal, githubConfigured, listArticles, readArticle, readAuthors } from "./github.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const AUTHOR_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const TITLES = new Set(["development-team", "maintainer", "contributor"]);
const MAX_TEXT_BYTES = 256 * 1024;
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const IMAGE_RE = /^journal\/articles\/([a-z0-9][a-z0-9-]{0,63})\/images\/([A-Za-z0-9._-]+\.(png|jpg|jpeg|gif|webp))$/;

const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...SECURITY_HEADERS },
  });
}

function fail(status, message) {
  return json({ error: message }, status);
}

export function publicIdentity(email, env) {
  const raw = env.ADMIN_PUBLIC_IDENTITIES;
  if (raw) {
    try {
      const map = JSON.parse(raw);
      const entry = map[String(email).toLowerCase()];
      if (typeof entry === "string" && entry.trim()) return entry.trim();
      if (entry && typeof entry === "object") {
        if (typeof entry.github === "string" && entry.github.trim()) return entry.github.trim();
        if (typeof entry.display === "string" && entry.display.trim()) return entry.display.trim();
      }
    } catch (_) {
      /* fall through to the generic public name */
    }
  }
  return "W2IN Journal maintainer";
}

export function isAdminPath(pathname) {
  const normalized = normalizePath(pathname);
  return normalized === "/admin" || normalized.startsWith("/admin/");
}

function normalizePath(pathname) {
  let decoded = String(pathname || "/");
  try {
    decoded = decodeURIComponent(decoded);
  } catch (_) {
    decoded = String(pathname || "/");
  }
  const parts = [];
  for (const part of decoded.replace(/\\/g, "/").toLowerCase().split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return "/" + parts.join("/");
}

export function checkWriteRequest(request, env) {
  const expectedOrigin = env.ADMIN_ORIGIN || "https://family.w2in.workers.dev";
  if (request.headers.get("origin") !== expectedOrigin) return "Origin is not allowed.";
  if (request.headers.get("x-w2in-csrf") !== "1") return "CSRF header is missing.";
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.startsWith("application/json")) return "JSON content type is required.";
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site") {
    return "Cross-site request is not allowed.";
  }
  return "";
}

function utf8Length(value) {
  return new TextEncoder().encode(value).length;
}

function decodeBase64(value) {
  const normalized = value.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 !== 0) {
    throw new Error("Image content is not valid base64.");
  }
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateArticle(article, slug) {
  if (!article || typeof article !== "object" || Array.isArray(article)) throw new Error("article.json must be an object.");
  for (const forbidden of ["titles", "authorTitles", "badges", "credit"]) {
    if (forbidden in article) throw new Error(`article.json must not set ${forbidden}; titles are managed in authors.json.`);
  }
  if (article.slug !== undefined && article.slug !== slug) throw new Error("article.json slug does not match its directory.");
  if (article.language !== "ja" && article.language !== "en") throw new Error("article.json language must be ja or en.");
  for (const field of ["title", "summary"]) {
    const value = article[field];
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`article.json ${field} must be an object.`);
    if (!["ja", "en"].some((lang) => typeof value[lang] === "string" && value[lang].trim())) {
      throw new Error(`article.json ${field} needs ja or en text.`);
    }
  }
  if (!Array.isArray(article.authors) || !article.authors.length || article.authors.some((id) => !AUTHOR_RE.test(String(id)))) {
    throw new Error("article.json authors must be a non-empty list of author IDs.");
  }
  if (article.coAuthors !== undefined && (!Array.isArray(article.coAuthors) || article.coAuthors.some((id) => !AUTHOR_RE.test(String(id))))) {
    throw new Error("article.json coAuthors must be a list of author IDs.");
  }
  if (article.profileUrl !== undefined && !(typeof article.profileUrl === "string" && article.profileUrl.startsWith("https://"))) {
    throw new Error("article.json profileUrl must start with https://.");
  }
  if (!validDate(article.publishedAt)) throw new Error("article.json publishedAt must be YYYY-MM-DD.");
  if (article.updatedAt !== undefined && !validDate(article.updatedAt)) throw new Error("article.json updatedAt must be YYYY-MM-DD.");
  if (article.draft !== undefined && typeof article.draft !== "boolean") throw new Error("article.json draft must be a boolean.");
  for (const field of ["categories", "tags"]) {
    if (article[field] !== undefined && (!Array.isArray(article[field]) || article[field].some((v) => typeof v !== "string"))) {
      throw new Error(`article.json ${field} must be a list of strings.`);
    }
  }
  if (article.translations !== undefined) {
    if (!article.translations || typeof article.translations !== "object" || Array.isArray(article.translations)) {
      throw new Error("article.json translations must be an object.");
    }
    for (const [lang, target] of Object.entries(article.translations)) {
      if (!["ja", "en"].includes(lang) || !SLUG_RE.test(String(target))) throw new Error("article.json translations are invalid.");
    }
  }
  const body = article.body;
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 || !(article.language in body)) {
    throw new Error("article.json body must contain exactly the article language.");
  }
  const bodyFile = body[article.language];
  if (bodyFile !== `body.${article.language}.md`) throw new Error(`article.json body must be body.${article.language}.md.`);
  if (article.images !== undefined) {
    if (!Array.isArray(article.images)) throw new Error("article.json images must be a list.");
    for (const image of article.images) {
      if (!image || typeof image !== "object" || typeof image.path !== "string" || !/^images\/[A-Za-z0-9._-]+\.(png|jpg|jpeg|gif|webp)$/.test(image.path)) {
        throw new Error("article.json image paths must be under images/.");
      }
    }
  }
}

function validateAuthors(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== "object" || !data.authors || typeof data.authors !== "object") {
    throw new Error("authors.json must contain an authors object.");
  }
  for (const [id, author] of Object.entries(data.authors)) {
    if (!AUTHOR_RE.test(id)) throw new Error(`authors.json has an invalid author id: ${id}`);
    if (!author || typeof author !== "object" || typeof author.name !== "string" || !author.name.trim()) {
      throw new Error(`authors.json author ${id} needs a name.`);
    }
    if (author.titles !== undefined) {
      if (!Array.isArray(author.titles) || author.titles.some((title) => !TITLES.has(title))) {
        throw new Error(`authors.json author ${id} has an unknown title.`);
      }
    }
    if (author.profileUrl !== undefined && !(typeof author.profileUrl === "string" && author.profileUrl.startsWith("https://"))) {
      throw new Error(`authors.json author ${id} profileUrl must start with https://.`);
    }
  }
  return data;
}

export function validateChanges(changes) {
  if (!Array.isArray(changes) || !changes.length || changes.length > 20) {
    throw new Error("changes must contain between 1 and 20 files.");
  }
  const seen = new Set();
  let articleSlug = null;
  let articleMeta = null;
  const normalized = [];

  for (const change of changes) {
    if (!change || typeof change !== "object" || typeof change.path !== "string") {
      throw new Error("Each change needs a path.");
    }
    const path = change.path;
    if (seen.has(path)) throw new Error(`Duplicate path: ${path}`);
    seen.add(path);
    if (change.expectedSha !== undefined && change.expectedSha !== null && !/^[0-9a-f]{40,64}$/.test(String(change.expectedSha))) {
      throw new Error(`Invalid expected SHA for ${path}.`);
    }
    const expectedSha = change.expectedSha || null;

    if (path === "journal/authors.json") {
      if (typeof change.content !== "string") throw new Error("authors.json content must be text.");
      if (utf8Length(change.content) > MAX_TEXT_BYTES) throw new Error("authors.json is too large.");
      validateAuthors(change.content);
      normalized.push({ path, content: change.content, encoding: "utf-8", expectedSha });
      continue;
    }

    const imageMatch = path.match(IMAGE_RE);
    if (imageMatch) {
      const slug = imageMatch[1];
      if (articleSlug && articleSlug !== slug) throw new Error("Only one article can be proposed at a time.");
      articleSlug = slug;
      if (typeof change.contentBase64 !== "string") throw new Error("Image changes need contentBase64.");
      const bytes = decodeBase64(change.contentBase64);
      if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Image is too large.");
      normalized.push({ path, content: change.contentBase64, encoding: "base64", expectedSha });
      continue;
    }

    const articleMatch = path.match(/^journal\/articles\/([a-z0-9][a-z0-9-]{0,63})\/(article\.json|body\.(ja|en)\.md)$/);
    if (!articleMatch) throw new Error(`Path is not allowed: ${path}`);
    const slug = articleMatch[1];
    if (articleSlug && articleSlug !== slug) throw new Error("Only one article can be proposed at a time.");
    articleSlug = slug;
    if (typeof change.content !== "string") throw new Error("Text changes need content.");
    if (utf8Length(change.content) > MAX_TEXT_BYTES) throw new Error("Text file is too large.");
    if (articleMatch[2] === "article.json") {
      let parsed;
      try {
        parsed = JSON.parse(change.content);
      } catch (error) {
        throw new Error(`article.json is not valid JSON: ${error.message}`);
      }
      validateArticle(parsed, slug);
      articleMeta = parsed;
    }
    normalized.push({ path, content: change.content, encoding: "utf-8", expectedSha });
  }

  return { slug: articleSlug || "authors", articleMeta, changes: normalized };
}

export function buildProposal(body, identity) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Proposal body must be an object.");
  const title = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 160) : "Journal update";
  const validated = validateChanges(body.changes);
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const suffix = crypto.randomUUID().slice(0, 8);
  const branch = `journal/proposal-${validated.slug}-${stamp}-${suffix}`;
  const authors = validated.articleMeta?.authors || [];
  const prBody = [
    "Submitted through the W2IN Journal admin.",
    "",
    `- Public identity: ${identity.publicName}`,
    `- Article author IDs: ${authors.length ? authors.join(", ") : "(authors.json only)"}`,
    `- Article slug: ${validated.slug}`,
    `- Base branch: main`,
    "",
    "The proposal branch and this pull request are public in the repository. Do not put confidential material here.",
  ].join("\n");
  return {
    branch,
    title: `Journal: ${title}`,
    commitMessage: `Journal proposal: ${title}`,
    body: prBody,
    changes: validated.changes,
  };
}

async function handleApi(request, env, identity, url, options) {
  const method = request.method;
  const path = url.pathname.slice("/admin/api".length);

  if (path === "/session" && method === "GET") {
    return json({
      publicName: publicIdentity(identity.email, env),
      githubConfigured: githubConfigured(env),
    });
  }

  if (["/authors", "/articles"].includes(path) || path.startsWith("/articles/")) {
    if (method !== "GET") return fail(405, "Method not allowed.");
    if (!githubConfigured(env)) return fail(503, "GitHub integration is not configured.");
    try {
      if (path === "/authors") {
        const file = await readAuthors(env, options);
        if (!file) return fail(404, "authors.json was not found.");
        return json({ path: file.path, sha: file.sha, content: file.content });
      }
      if (path === "/articles") {
        return json({ articles: await listArticles(env, options) });
      }
      const slug = decodeURIComponent(path.slice("/articles/".length));
      if (!SLUG_RE.test(slug)) return fail(400, "Invalid article slug.");
      return json({ files: await readArticle(env, slug, options) });
    } catch (error) {
      return fail(502, error.message);
    }
  }

  if (path === "/proposals" && method === "POST") {
    const csrf = checkWriteRequest(request, env);
    if (csrf) return fail(403, csrf);
    const declared = Number(request.headers.get("content-length") || 0);
    if (declared > MAX_BODY_BYTES) return fail(413, "Request is too large.");
    const text = await request.text();
    if (utf8Length(text) > MAX_BODY_BYTES) return fail(413, "Request is too large.");
    let body;
    try {
      body = JSON.parse(text);
    } catch (_) {
      return fail(400, "Request body is not valid JSON.");
    }
    if (!githubConfigured(env)) return fail(503, "GitHub integration is not configured.");
    let proposal;
    try {
      proposal = buildProposal(body, { publicName: publicIdentity(identity.email, env) });
    } catch (error) {
      return fail(400, error.message);
    }
    try {
      return json(await createProposal(env, proposal, options), 201);
    } catch (error) {
      if (error.name === "ConflictError") {
        return json({ error: error.message, paths: error.paths }, 409);
      }
      return fail(502, error.message);
    }
  }

  return fail(404, "Not found.");
}

export async function handleAdmin(request, env, options = {}) {
  const url = new URL(request.url);
  if (!isAdminPath(url.pathname)) return null;
  if (!accessConfigured(env)) return fail(403, "Admin access is not configured.");
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return fail(403, "Cloudflare Access is required.");
  let identity;
  try {
    identity = await verifyAccessJwt(token, env, options);
  } catch (_) {
    return fail(403, "Access was not accepted.");
  }
  if (!isAllowedAdminEmail(identity.email, env)) return fail(403, "This account is not allowed to administer the Journal.");

  if (url.pathname === "/admin") {
    return new Response(null, { status: 308, headers: { location: "/admin/", ...SECURITY_HEADERS } });
  }

  if (url.pathname.startsWith("/admin/api/")) {
    return handleApi(request, env, identity, url, options);
  }

  if (request.method !== "GET" && request.method !== "HEAD") return fail(405, "Method not allowed.");
  if (/%|\\|\.\./.test(url.pathname) || url.pathname.includes("//")) return fail(400, "Invalid path.");
  const assetPath = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  const asset = await env.ASSETS.fetch(new Request(new URL(assetPath, url), { method: request.method, headers: request.headers }));
  if (!asset.ok) return fail(404, "Not found.");
  const headers = new Headers(asset.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  return new Response(request.method === "HEAD" ? null : asset.body, { status: 200, headers });
}
