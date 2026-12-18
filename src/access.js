const JWKS_TTL_MS = 5 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;
let jwksCache = { url: "", keys: null, fetchedAt: 0 };

export function normalizeTeamDomain(value) {
  if (typeof value !== "string") return "";
  let domain = value.trim();
  if (domain.startsWith("https://")) domain = domain.slice(8);
  else if (domain.startsWith("http://")) domain = domain.slice(7);
  return domain.replace(/\/+$/, "").toLowerCase();
}

export function accessConfigured(env) {
  return Boolean(
    normalizeTeamDomain(env.ACCESS_TEAM_DOMAIN) &&
      typeof env.ACCESS_AUD === "string" &&
      env.ACCESS_AUD.trim() &&
      typeof env.ADMIN_EMAILS === "string" &&
      env.ADMIN_EMAILS.trim(),
  );
}

export function allowedAdminEmails(env) {
  return new Set(
    String(env.ADMIN_EMAILS || "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAllowedAdminEmail(email, env) {
  if (typeof email !== "string" || !email.trim()) return false;
  return allowedAdminEmails(env).has(email.trim().toLowerCase());
}

function base64UrlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(value)));
}

export function clearJwksCache() {
  jwksCache = { url: "", keys: null, fetchedAt: 0 };
}

async function loadJwks(teamDomain, fetchImpl, now) {
  const url = `https://${teamDomain}/cdn-cgi/access/certs`;
  if (jwksCache.url === url && jwksCache.keys && now - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const response = await fetchImpl(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`JWKS request failed: ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.keys)) throw new Error("JWKS is invalid");
  jwksCache = { url, keys: data.keys, fetchedAt: now };
  return data.keys;
}

export async function verifyAccessJwt(token, env, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const now = options.now || Date.now();
  const teamDomain = normalizeTeamDomain(env.ACCESS_TEAM_DOMAIN);
  const audience = env.ACCESS_AUD;
  if (!teamDomain || !audience) throw new Error("Access is not configured");
  if (typeof token !== "string") throw new Error("Access JWT is missing");

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Access JWT is malformed");
  const header = decodeJsonPart(parts[0]);
  const payload = decodeJsonPart(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Access JWT header is not supported");
  }
  if (payload.iss !== `https://${teamDomain}`) throw new Error("Access JWT issuer mismatch");
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(audience)) throw new Error("Access JWT audience mismatch");
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= now - CLOCK_SKEW_MS) {
    throw new Error("Access JWT has expired");
  }
  if (typeof payload.nbf === "number" && payload.nbf * 1000 > now + CLOCK_SKEW_MS) {
    throw new Error("Access JWT is not yet valid");
  }

  const keys = await loadJwks(teamDomain, fetchImpl, now);
  const jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) throw new Error("Access JWT key was not found");
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) throw new Error("Access JWT signature is invalid");

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email) throw new Error("Access JWT has no email");
  return { email, claims: payload };
}
