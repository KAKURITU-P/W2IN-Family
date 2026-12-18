import { handleAdmin } from "./admin.js";

const TEAPOT_PATHS = new Set(["/418", "/418.html"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const admin = await handleAdmin(request, env);
    if (admin) return admin;

    if (!TEAPOT_PATHS.has(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { allow: "GET, HEAD" },
      });
    }

    const page = await env.ASSETS.fetch(
      new Request(new URL("/418.html", url), {
        method: "GET",
        headers: request.headers,
      }),
    );

    const headers = new Headers(page.headers);
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("x-robots-tag", "noindex");

    return new Response(request.method === "HEAD" ? null : page.body, {
      status: 418,
      statusText: "I'm a Teapot",
      headers,
    });
  },
};
