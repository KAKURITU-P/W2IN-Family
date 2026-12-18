import assert from "node:assert/strict";
import { clearJwksCache } from "../src/access.js";
import {
  buildProposal,
  checkWriteRequest,
  handleAdmin,
  isAdminPath,
  publicIdentity,
  validateChanges,
} from "../src/admin.js";

const ORIGIN = "https://family.w2in.workers.dev";
const ENV = { ADMIN_ORIGIN: ORIGIN };

function writeRequest(headers = {}) {
  return new Request(`${ORIGIN}/admin/api/proposals`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "x-w2in-csrf": "1",
      "content-type": "application/json",
      ...headers,
    },
    body: "{}",
  });
}

function article(overrides = {}) {
  return {
    slug: "example",
    language: "ja",
    title: { ja: "タイトル" },
    summary: { ja: "概要" },
    authors: ["alice"],
    publishedAt: "2026-12-18",
    body: { ja: "body.ja.md" },
    ...overrides,
  };
}

function articleChange(meta = article(), slug = "example") {
  return { path: `journal/articles/${slug}/article.json`, content: JSON.stringify(meta, null, 2) };
}

Deno.test("admin paths are explicit", () => {
  assert.equal(isAdminPath("/admin"), true);
  assert.equal(isAdminPath("/admin/"), true);
  assert.equal(isAdminPath("/admin/api/session"), true);
  assert.equal(isAdminPath("//admin/"), true);
  assert.equal(isAdminPath("/admin%2Findex.html"), true);
  assert.equal(isAdminPath("/ADMIN/"), true);
  assert.equal(isAdminPath("/foo/../admin/"), true);
  assert.equal(isAdminPath("/administrator"), false);
  assert.equal(isAdminPath("/journal/"), false);
});

Deno.test("write requests require origin, CSRF header, JSON and same-site", () => {
  assert.equal(checkWriteRequest(writeRequest(), ENV), "");
  assert.match(checkWriteRequest(writeRequest({ origin: "https://evil.example" }), ENV), /Origin/);
  assert.match(checkWriteRequest(writeRequest({ "x-w2in-csrf": "" }), ENV), /CSRF/);
  assert.match(checkWriteRequest(writeRequest({ "content-type": "text/plain" }), ENV), /JSON/);
  assert.match(checkWriteRequest(writeRequest({ "sec-fetch-site": "cross-site" }), ENV), /Cross-site/);
});

Deno.test("a valid article and author change are accepted", () => {
  const result = validateChanges([
    articleChange(),
    { path: "journal/articles/example/body.ja.md", content: "# 本文\n" },
    {
      path: "journal/authors.json",
      content: JSON.stringify({ authors: { alice: { name: "Alice", titles: ["maintainer", "contributor"] } } }),
    },
  ]);
  assert.equal(result.slug, "example");
  assert.equal(result.changes.length, 3);
});

Deno.test("path traversal and unlisted paths are rejected", () => {
  assert.throws(() => validateChanges([{ path: "README.md", content: "x" }]), /not allowed/);
  assert.throws(
    () => validateChanges([{ path: "journal/articles/example/../../secret.md", content: "x" }]),
    /not allowed/,
  );
  assert.throws(
    () => validateChanges([{ path: "journal/articles/example/images/../../x.png", contentBase64: "aGVsbG8=" }]),
    /not allowed/,
  );
});

Deno.test("only one article can be proposed at a time", () => {
  assert.throws(
    () =>
      validateChanges([
        articleChange(article({ slug: "one" }), "one"),
        articleChange(article({ slug: "two" }), "two"),
      ]),
    /one article/,
  );
});

Deno.test("article titles cannot be set from the article body", () => {
  assert.throws(
    () => validateChanges([articleChange(article({ titles: ["maintainer"] }))]),
    /titles are managed/,
  );
});

Deno.test("unknown author titles are rejected", () => {
  assert.throws(
    () =>
      validateChanges([
        {
          path: "journal/authors.json",
          content: JSON.stringify({ authors: { alice: { name: "Alice", titles: ["admin"] } } }),
        },
      ]),
    /unknown title/,
  );
});

Deno.test("image changes use base64 and stay under images/", () => {
  const result = validateChanges([
    { path: "journal/articles/example/images/pad.png", contentBase64: "aGVsbG8=" },
  ]);
  assert.equal(result.changes[0].encoding, "base64");
});

Deno.test("proposal metadata uses only the public identity", () => {
  const proposal = buildProposal(
    { title: "Example", changes: [articleChange()] },
    { publicName: "octocat" },
  );
  assert.match(proposal.branch, /^journal\/proposal-example-/);
  assert.match(proposal.body, /Public identity: octocat/);
  assert.doesNotMatch(proposal.body, /@example\.com/);
  assert.match(proposal.body, /Article author IDs: alice/);
  assert.match(proposal.title, /^Journal: Example/);
});

Deno.test("public identity never falls back to the email", () => {
  const email = "admin@example.com";
  assert.equal(publicIdentity(email, {}), "W2IN Journal maintainer");
  assert.equal(
    publicIdentity(email, { ADMIN_PUBLIC_IDENTITIES: JSON.stringify({ [email]: "octocat" }) }),
    "octocat",
  );
  assert.equal(
    publicIdentity(email, { ADMIN_PUBLIC_IDENTITIES: JSON.stringify({ [email]: { display: "Octo Admin" } }) }),
    "Octo Admin",
  );
});

Deno.test("an invalid expected SHA is rejected", () => {
  assert.throws(
    () => validateChanges([{ ...articleChange(), expectedSha: "not-a-sha" }]),
    /expected SHA/,
  );
});

Deno.test("admin routes default to deny", async () => {
  const missing = await handleAdmin(new Request(`${ORIGIN}/admin/`), {});
  assert.equal(missing.status, 403);
  const preview = await handleAdmin(new Request("https://preview.example.workers.dev/admin/"), {});
  assert.equal(preview.status, 403);
  const configured = {
    ACCESS_TEAM_DOMAIN: "w2in.cloudflareaccess.com",
    ACCESS_AUD: "aud",
    ADMIN_EMAILS: "admin@example.com",
  };
  const noToken = await handleAdmin(new Request(`${ORIGIN}/admin/`), configured);
  assert.equal(noToken.status, 403);
  const badToken = await handleAdmin(
    new Request(`${ORIGIN}/admin/`, { headers: { "cf-access-jwt-assertion": "a.b.c" } }),
    configured,
  );
  assert.equal(badToken.status, 403);
});

const NOW = 1_800_000_000_000;
const TEAM = "w2in.cloudflareaccess.com";
const keyPair = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"],
);
const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function jsonPart(value) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

async function accessToken(email) {
  const input = `${jsonPart({ alg: "RS256", typ: "JWT", kid: "kid" })}.${jsonPart({
    iss: `https://${TEAM}`,
    aud: "aud",
    exp: Math.floor(NOW / 1000) + 300,
    nbf: Math.floor(NOW / 1000) - 10,
    email,
  })}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(input));
  return `${input}.${base64Url(new Uint8Array(signature))}`;
}

Deno.test("an allowed Access identity can read the admin page and session", async () => {
  clearJwksCache();
  const env = {
    ACCESS_TEAM_DOMAIN: TEAM,
    ACCESS_AUD: "aud",
    ADMIN_EMAILS: "admin@example.com",
    ADMIN_ORIGIN: ORIGIN,
    ADMIN_PUBLIC_IDENTITIES: JSON.stringify({ "admin@example.com": { github: "octocat" } }),
    ASSETS: {
      fetch: async () => new Response("<html>admin</html>", { status: 200, headers: { "content-type": "text/html" } }),
    },
  };
  const fetchImpl = async (url) => {
    assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`);
    return new Response(JSON.stringify({ keys: [{ ...publicJwk, kid: "kid", alg: "RS256" }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  const token = await accessToken("admin@example.com");
  const options = { fetchImpl, now: NOW };
  const page = await handleAdmin(
    new Request(`${ORIGIN}/admin/`, { headers: { "cf-access-jwt-assertion": token } }),
    env,
    options,
  );
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "<html>admin</html>");
  const session = await handleAdmin(
    new Request(`${ORIGIN}/admin/api/session`, { headers: { "cf-access-jwt-assertion": token } }),
    env,
    options,
  );
  assert.equal(session.status, 200);
  const sessionBody = await session.json();
  assert.equal(sessionBody.publicName, "octocat");
  assert.equal("email" in sessionBody, false);
});

Deno.test("an Access identity outside the allowlist is rejected", async () => {
  clearJwksCache();
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", ADMIN_EMAILS: "admin@example.com", ADMIN_ORIGIN: ORIGIN };
  const fetchImpl = async () =>
    new Response(JSON.stringify({ keys: [{ ...publicJwk, kid: "kid", alg: "RS256" }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const response = await handleAdmin(
    new Request(`${ORIGIN}/admin/`, { headers: { "cf-access-jwt-assertion": await accessToken("other@example.com") } }),
    env,
    { fetchImpl, now: NOW },
  );
  assert.equal(response.status, 403);
});
