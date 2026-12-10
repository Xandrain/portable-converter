import { httpsRedirect, oldConverterRedirect } from "./redirects";

// Sends plain-HTTP visits to HTTPS, serves /tools/engines/<key> from R2, redirects the old
// converter address /tools/convert/ to /tools/converters/, and serves everything else from
// the static assets.
interface Env {
  ASSETS: Fetcher;
  ENGINES: R2Bucket;
}

const ENGINES_PREFIX = "/tools/engines/";

// Same isolation headers as cloudflare/_headers: required by multithreaded WebAssembly.
const ISOLATION = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

const TYPES: Record<string, string> = {
  wasm: "application/wasm",
  js: "text/javascript",
  mjs: "text/javascript",
  json: "application/json",
};

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const secure = httpsRedirect(url);
    if (secure) return Response.redirect(secure, 301);
    if (url.pathname === "/tools") return Response.redirect(`${url.origin}/tools/${url.search}`, 301);
    if (url.pathname.startsWith(ENGINES_PREFIX)) return cachedEngine(request, env, url, ctx);
    const moved = oldConverterRedirect(url);
    if (moved) return Response.redirect(moved, 301);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

/**
 * Engine files are served from Cloudflare's edge cache when possible, so repeated
 * downloads (or a download loop) do not read R2 again. Every read of R2 also goes
 * through this Worker, whose free plan stops at 100,000 requests a day: at most about
 * 3 million R2 reads a month, below the 10 million free Class B operations.
 */
async function cachedEngine(request: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const plain = request.method === "GET" && !request.headers.has("Range");
  const cache = caches.default;
  const key = new Request(url.toString(), { method: "GET" });
  if (plain) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const response = await engine(request, env, url);
  if (plain && response.status === 200) ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

async function engine(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const key = decodeURIComponent(url.pathname.slice(ENGINES_PREFIX.length));
  if (!key || key.includes("..")) return new Response("Not found", { status: 404 });
  const object = await env.ENGINES.get(key, { onlyIf: request.headers, range: request.headers });
  if (object === null) return new Response("Not found", { status: 404, headers: ISOLATION });

  const headers = new Headers(ISOLATION);
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  // Engine keys contain their version (ffmpeg-core/0.12.10/...): never stale.
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  if (!headers.has("Content-Type")) {
    const ext = key.split(".").pop() ?? "";
    headers.set("Content-Type", TYPES[ext] ?? "application/octet-stream");
  }
  if (!("body" in object)) return new Response(null, { status: 304, headers });
  // R2 reports a range even for a plain GET: answer 206 only when one was asked for.
  if (request.headers.has("Range") && object.range && "offset" in object.range) {
    const { offset = 0, length = object.size - offset } = object.range as { offset?: number; length?: number };
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
  }
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}
