import assert from "node:assert/strict";
import {
  clearJwksCache,
  isAllowedAdminEmail,
  verifyAccessJwt,
} from "../src/access.js";

const NOW = 1_800_000_000_000;
const TEAM = "w2in.cloudflareaccess.com";
const ENV = {
  ACCESS_TEAM_DOMAIN: TEAM,
  ACCESS_AUD: "aud-123",
  ADMIN_EMAILS: "admin@example.com, second@example.com",
};

const keyPair = await crypto.subtle.generateKey(
  {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  },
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

async function makeJwt(payload, { key = keyPair.privateKey, kid = "test-kid", alg = "RS256" } = {}) {
  const input = `${jsonPart({ alg, typ: "JWT", kid })}.${jsonPart(payload)}`;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(input),
  );
  return `${input}.${base64Url(new Uint8Array(signature))}`;
}

function payload(overrides = {}) {
  return {
    iss: `https://${TEAM}`,
    aud: "aud-123",
    exp: Math.floor(NOW / 1000) + 300,
    nbf: Math.floor(NOW / 1000) - 10,
    email: "admin@example.com",
    ...overrides,
  };
}

function jwksFetch() {
  return async (url) => {
    assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`);
    return new Response(
      JSON.stringify({ keys: [{ ...publicJwk, kid: "test-kid", alg: "RS256", use: "sig" }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
}

Deno.test("valid Access JWT returns the email", async () => {
  clearJwksCache();
  const token = await makeJwt(payload());
  const identity = await verifyAccessJwt(token, ENV, { fetchImpl: jwksFetch(), now: NOW });
  assert.equal(identity.email, "admin@example.com");
});

Deno.test("expired, wrong audience and wrong issuer are rejected", async () => {
  clearJwksCache();
  const cases = [
    payload({ exp: Math.floor(NOW / 1000) - 120 }),
    payload({ aud: "other-aud" }),
    payload({ iss: "https://evil.cloudflareaccess.com" }),
  ];
  for (const claims of cases) {
    const token = await makeJwt(claims);
    await assert.rejects(() => verifyAccessJwt(token, ENV, { fetchImpl: jwksFetch(), now: NOW }));
  }
});

Deno.test("bad signature and unsupported algorithm are rejected", async () => {
  clearJwksCache();
  const other = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const bad = await makeJwt(payload(), { key: other.privateKey });
  await assert.rejects(() => verifyAccessJwt(bad, ENV, { fetchImpl: jwksFetch(), now: NOW }));
  const none = await makeJwt(payload(), { alg: "none" });
  await assert.rejects(() => verifyAccessJwt(none, ENV, { fetchImpl: jwksFetch(), now: NOW }));
});

Deno.test("missing email and JWKS failure are rejected", async () => {
  clearJwksCache();
  const noEmail = await makeJwt(payload({ email: undefined }));
  await assert.rejects(() => verifyAccessJwt(noEmail, ENV, { fetchImpl: jwksFetch(), now: NOW }));
  const token = await makeJwt(payload());
  clearJwksCache();
  await assert.rejects(() =>
    verifyAccessJwt(token, ENV, {
      fetchImpl: async () => new Response("no", { status: 500 }),
      now: NOW,
    })
  );
});

Deno.test("email allowlist is explicit", () => {
  assert.equal(isAllowedAdminEmail("admin@example.com", ENV), true);
  assert.equal(isAllowedAdminEmail("ADMIN@example.com", ENV), true);
  assert.equal(isAllowedAdminEmail("other@example.com", ENV), false);
  assert.equal(isAllowedAdminEmail("", ENV), false);
});
