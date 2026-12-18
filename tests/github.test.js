import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import {
  clearTokenCache,
  createAppJwt,
  createProposal,
  githubConfigured,
  repository,
} from "../src/github.js";

const NOW = 1_800_000_000_000;
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
});

function base64UrlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - (normalized.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function pemToDer(pem) {
  return Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

Deno.test("GitHub App JWT is signed and has the expected claims", async () => {
  const jwt = await createAppJwt("12345", privateKey, NOW);
  const [header, payload, signature] = jwt.split(".");
  const claims = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)));
  assert.equal(claims.iss, "12345");
  assert.equal(claims.iat, Math.floor(NOW / 1000) - 60);
  assert.equal(claims.exp - claims.iat, 600);
  const key = await crypto.subtle.importKey(
    "spki",
    pemToDer(publicKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlToBytes(signature),
    new TextEncoder().encode(`${header}.${payload}`),
  );
  assert.equal(valid, true);
});

Deno.test("configuration helpers validate the repository", () => {
  assert.equal(githubConfigured({ GITHUB_APP_ID: "1", GITHUB_APP_PRIVATE_KEY: "x", GITHUB_INSTALLATION_ID: "2" }), true);
  assert.equal(githubConfigured({}), false);
  assert.equal(repository({}), "KAKURITU-P/W2IN-Family");
  assert.throws(() => repository({ GITHUB_REPOSITORY: "../bad" }));
});

Deno.test("proposal creates a branch and PR without writing to main", async () => {
  clearTokenCache();
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    calls.push({ path, method: init.method || "GET", body: init.body });
    if (path === "/app/installations/42/access_tokens") {
      return jsonResponse({ token: "installation-token", expires_at: new Date(NOW + 3_600_000).toISOString() });
    }
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/ref/heads/main") return jsonResponse({ object: { sha: "base" } });
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/commits/base") return jsonResponse({ tree: { sha: "tree0" } });
    if (path === "/repos/KAKURITU-P/W2IN-Family/contents/journal/articles/example/article.json") {
      return jsonResponse({ type: "file", sha: "sha1" });
    }
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/blobs") return jsonResponse({ sha: "blob1" });
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/trees") return jsonResponse({ sha: "tree1" });
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/commits") return jsonResponse({ sha: "commit1" });
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/refs") return jsonResponse({ ref: "refs/heads/branch" });
    if (path === "/repos/KAKURITU-P/W2IN-Family/pulls") {
      return jsonResponse({ number: 7, html_url: "https://github.com/KAKURITU-P/W2IN-Family/pull/7" });
    }
    return new Response("not found", { status: 404 });
  };
  const env = {
    GITHUB_APP_ID: "12345",
    GITHUB_APP_PRIVATE_KEY: privateKey,
    GITHUB_INSTALLATION_ID: "42",
    GITHUB_REPOSITORY: "KAKURITU-P/W2IN-Family",
  };
  const result = await createProposal(
    env,
    {
      branch: "journal/proposal-example-1",
      commitMessage: "Journal proposal: Example",
      title: "Journal: Example",
      body: "Submitted by admin@example.com",
      changes: [{ path: "journal/articles/example/article.json", content: "{}", encoding: "utf-8", expectedSha: "sha1" }],
    },
    { fetchImpl, now: NOW },
  );
  assert.equal(result.branch, "journal/proposal-example-1");
  assert.equal(result.commit, "commit1");
  assert.equal(result.pullRequest.number, 7);
  const refWrites = calls.filter((call) => call.path.endsWith("/git/refs") && call.method === "POST");
  assert.equal(refWrites.length, 1);
  assert.match(String(refWrites[0].body), /refs\/heads\/journal\/proposal-example-1/);
  assert.doesNotMatch(String(refWrites[0].body), /refs\/heads\/main/);
  const pr = calls.find((call) => call.path.endsWith("/pulls"));
  assert.match(String(pr.body), /"base":"main"/);
});

Deno.test("a changed file SHA stops the proposal before any write", async () => {
  clearTokenCache();
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    calls.push({ path, method: init.method || "GET" });
    if (path === "/app/installations/42/access_tokens") {
      return jsonResponse({ token: "installation-token", expires_at: new Date(NOW + 3_600_000).toISOString() });
    }
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/ref/heads/main") return jsonResponse({ object: { sha: "base" } });
    if (path === "/repos/KAKURITU-P/W2IN-Family/git/commits/base") return jsonResponse({ tree: { sha: "tree0" } });
    if (path === "/repos/KAKURITU-P/W2IN-Family/contents/journal/articles/example/article.json") {
      return jsonResponse({ type: "file", sha: "changed-on-main" });
    }
    throw new Error(`unexpected call: ${path}`);
  };
  const env = {
    GITHUB_APP_ID: "12345",
    GITHUB_APP_PRIVATE_KEY: privateKey,
    GITHUB_INSTALLATION_ID: "42",
    GITHUB_REPOSITORY: "KAKURITU-P/W2IN-Family",
  };
  await assert.rejects(
    () =>
      createProposal(
        env,
        {
          branch: "journal/proposal-example-1",
          commitMessage: "Journal proposal: Example",
          title: "Journal: Example",
          body: "Submitted",
          changes: [{ path: "journal/articles/example/article.json", content: "{}", encoding: "utf-8", expectedSha: "sha1" }],
        },
        { fetchImpl, now: NOW },
      ),
    (error) => error.name === "ConflictError" && error.paths.includes("journal/articles/example/article.json"),
  );
  assert.equal(calls.some((call) => call.path.endsWith("/git/blobs") || call.path.endsWith("/git/refs") || call.path.endsWith("/pulls")), false);
});
