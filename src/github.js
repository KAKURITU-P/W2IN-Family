const API_ROOT = "https://api.github.com";
const USER_AGENT = "W2IN-Family-Journal";
let tokenCache = { installationId: "", token: "", expiresAt: 0 };

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "GitHubError";
    this.status = status;
  }
}

export function clearTokenCache() {
  tokenCache = { installationId: "", token: "", expiresAt: 0 };
}

export function githubConfigured(env) {
  return Boolean(env.GITHUB_APP_ID && env.GITHUB_APP_PRIVATE_KEY && env.GITHUB_INSTALLATION_ID);
}

export function repository(env) {
  const value = env.GITHUB_REPOSITORY || "KAKURITU-P/W2IN-Family";
  const parts = value.split("/");
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value) ||
    parts.some((part) => part === "." || part === "..")
  ) {
    throw new Error("GITHUB_REPOSITORY is invalid");
  }
  return value;
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function jsonPart(value) {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function concatBytes(...parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function derLength(length) {
  if (length < 0x80) return Uint8Array.of(length);
  const bytes = [];
  let value = length;
  while (value > 0) {
    bytes.unshift(value & 0xff);
    value >>= 8;
  }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function wrapPkcs1(pkcs1) {
  const version = Uint8Array.of(0x02, 0x01, 0x00);
  const algorithm = Uint8Array.of(0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00);
  const privateKey = concatBytes(Uint8Array.of(0x04), derLength(pkcs1.length), pkcs1);
  const inner = concatBytes(version, algorithm, privateKey);
  return concatBytes(Uint8Array.of(0x30), derLength(inner.length), inner);
}

function pemToDer(pem) {
  const text = String(pem || "").replace(/\\n/g, "\n").trim();
  const pkcs8 = text.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/);
  const pkcs1 = text.match(/-----BEGIN RSA PRIVATE KEY-----([\s\S]*?)-----END RSA PRIVATE KEY-----/);
  const match = pkcs8 || pkcs1;
  if (!match) throw new Error("GitHub App private key is not a PEM private key");
  const binary = atob(match[1].replace(/\s+/g, ""));
  const der = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) der[i] = binary.charCodeAt(i);
  return pkcs8 ? der : wrapPkcs1(der);
}

async function importPrivateKey(pem) {
  return crypto.subtle.importKey(
    "pkcs8",
    pemToDer(pem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function createAppJwt(appId, privateKeyPem, now = Date.now()) {
  const issuedAt = Math.floor(now / 1000) - 60;
  const payload = { iat: issuedAt, exp: issuedAt + 600, iss: String(appId) };
  const signingInput = `${jsonPart({ alg: "RS256", typ: "JWT" })}.${jsonPart(payload)}`;
  const key = await importPrivateKey(privateKeyPem);
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export async function installationToken(env, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const now = options.now || Date.now();
  const installationId = String(env.GITHUB_INSTALLATION_ID || "");
  if (!githubConfigured(env) || !installationId) throw new Error("GitHub App is not configured");
  if (tokenCache.token && tokenCache.installationId === installationId && tokenCache.expiresAt > now + 60_000) {
    return tokenCache.token;
  }
  const jwt = await createAppJwt(env.GITHUB_APP_ID, env.GITHUB_APP_PRIVATE_KEY, now);
  const response = await fetchImpl(`${API_ROOT}/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${jwt}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": USER_AGENT,
    },
  });
  if (!response.ok) throw new GitHubError(response.status, `GitHub installation token request failed: ${response.status}`);
  const data = await response.json();
  if (!data.token || !data.expires_at) throw new Error("GitHub installation token response is invalid");
  tokenCache = { installationId, token: data.token, expiresAt: Date.parse(data.expires_at) };
  return data.token;
}

async function githubRequest(env, path, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const token = await installationToken(env, options);
  const method = options.method || "GET";
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": USER_AGENT,
  };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetchImpl(`${API_ROOT}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.json()).message || "";
    } catch (_) {
      /* no JSON body */
    }
    throw new GitHubError(response.status, `GitHub API ${method} ${path} failed: ${response.status} ${detail}`.trim());
  }
  if (response.status === 204) return null;
  return response.json();
}

function decodeContent(file) {
  if (!file || file.encoding !== "base64" || typeof file.content !== "string") return "";
  const binary = atob(file.content.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function getFile(env, path, options) {
  try {
    const file = await githubRequest(env, `/repos/${repository(env)}/contents/${path}`, options);
    if (Array.isArray(file) || file.type !== "file") return null;
    return { path: file.path, sha: file.sha, size: file.size, content: decodeContent(file) };
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return null;
    throw error;
  }
}

function encodedPath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function fileSha(env, path, ref, options = {}) {
  try {
    const file = await githubRequest(
      env,
      `/repos/${repository(env)}/contents/${encodedPath(path)}?ref=${encodeURIComponent(ref)}`,
      options,
    );
    if (Array.isArray(file)) return "directory";
    return file && file.type === "file" ? file.sha : null;
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return null;
    throw error;
  }
}

export async function listArticles(env, options = {}) {
  const repo = repository(env);
  let entries;
  try {
    entries = await githubRequest(env, `/repos/${repo}/contents/journal/articles`, options);
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return [];
    throw error;
  }
  if (!Array.isArray(entries)) return [];
  const articles = [];
  for (const entry of entries) {
    if (entry.type !== "dir") continue;
    const file = await getFile(env, `journal/articles/${encodeURIComponent(entry.name)}/article.json`, options);
    if (!file) continue;
    let article = null;
    try {
      article = JSON.parse(file.content);
    } catch (_) {
      article = null;
    }
    articles.push({ slug: entry.name, path: file.path, sha: file.sha, article });
  }
  articles.sort((a, b) => String(b.article?.publishedAt || "").localeCompare(String(a.article?.publishedAt || "")));
  return articles;
}

export async function readArticle(env, slug, options = {}) {
  const repo = repository(env);
  const entries = await githubRequest(env, `/repos/${repo}/contents/journal/articles/${encodeURIComponent(slug)}`, options);
  if (!Array.isArray(entries)) throw new Error("Article directory is invalid");
  const files = [];
  for (const entry of entries) {
    if (entry.type === "dir") {
      files.push({ path: entry.path, type: "dir", sha: entry.sha, size: entry.size });
      continue;
    }
    if (!/\.(json|md)$/i.test(entry.name)) {
      files.push({ path: entry.path, type: "file", sha: entry.sha, size: entry.size, content: null });
      continue;
    }
    const file = await getFile(env, entry.path, options);
    if (file) files.push({ ...file, type: "file" });
  }
  return files;
}

export async function readAuthors(env, options = {}) {
  return getFile(env, "journal/authors.json", options);
}

export async function createProposal(env, proposal, options = {}) {
  const repo = repository(env);
  const ref = await githubRequest(env, `/repos/${repo}/git/ref/heads/main`, options);
  const baseSha = ref.object.sha;
  const baseCommit = await githubRequest(env, `/repos/${repo}/git/commits/${baseSha}`, options);

  const conflicts = [];
  for (const change of proposal.changes) {
    const current = await fileSha(env, change.path, baseSha, options);
    const expected = change.expectedSha || null;
    if (current !== expected) conflicts.push(change.path);
  }
  if (conflicts.length) {
    const error = new Error("Files changed on main since they were loaded.");
    error.name = "ConflictError";
    error.paths = conflicts;
    throw error;
  }

  const treeEntries = [];
  for (const change of proposal.changes) {
    const blob = await githubRequest(env, `/repos/${repo}/git/blobs`, {
      ...options,
      method: "POST",
      body: { content: change.content, encoding: change.encoding || "utf-8" },
    });
    treeEntries.push({ path: change.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const tree = await githubRequest(env, `/repos/${repo}/git/trees`, {
    ...options,
    method: "POST",
    body: { base_tree: baseCommit.tree.sha, tree: treeEntries },
  });
  const commit = await githubRequest(env, `/repos/${repo}/git/commits`, {
    ...options,
    method: "POST",
    body: { message: proposal.commitMessage, tree: tree.sha, parents: [baseSha] },
  });
  await githubRequest(env, `/repos/${repo}/git/refs`, {
    ...options,
    method: "POST",
    body: { ref: `refs/heads/${proposal.branch}`, sha: commit.sha },
  });
  const pull = await githubRequest(env, `/repos/${repo}/pulls`, {
    ...options,
    method: "POST",
    body: {
      title: proposal.title,
      head: proposal.branch,
      base: "main",
      body: proposal.body,
      draft: true,
    },
  });
  return {
    branch: proposal.branch,
    commit: commit.sha,
    base: baseSha,
    pullRequest: { number: pull.number, url: pull.html_url },
  };
}
