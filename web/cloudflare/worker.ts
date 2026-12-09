// Serves /convert/engines/<key> from R2; everything else from the static assets.
interface Env {
  ASSETS: Fetcher;
  ENGINES: R2Bucket;
}

const ENGINES_PREFIX = "/convert/engines/";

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
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/convert") {
      return Response.redirect(`${url.origin}/convert/${url.search}`, 301);
    }
    if (url.pathname.startsWith(ENGINES_PREFIX)) return engine(request, env, url);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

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
  // Engine keys contain their version (ffmpeg/0.12.10/ffmpeg-core.wasm): never stale.
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  if (!headers.has("Content-Type")) {
    const ext = key.split(".").pop() ?? "";
    headers.set("Content-Type", TYPES[ext] ?? "application/octet-stream");
  }
  if (!("body" in object)) return new Response(null, { status: 304, headers });
  if (object.range && "offset" in object.range) {
    const { offset = 0, length = object.size - offset } = object.range as { offset?: number; length?: number };
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
  }
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}
