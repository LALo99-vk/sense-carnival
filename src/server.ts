import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/**
 * Nothing between us and the visitor compresses: the load balancer passes
 * bodies through untouched and there is no CDN in front of it, so a tournament
 * page went over the wire as a quarter-megabyte of uncompressed JSON. Gzip cuts
 * the sheet payload by about 8x.
 *
 * `CompressionStream` is a transform, so a streamed SSR response keeps
 * streaming -- we are not buffering the page to compress it.
 */
const COMPRESSIBLE =
  /^(?:text\/|application\/(?:json|javascript|xml|manifest\+json)|image\/svg\+xml)/i;

/** Below this, the gzip header costs more than the saving. */
const MIN_COMPRESS_BYTES = 1024;

function wantsGzip(request: Request): boolean {
  return /\bgzip\b/i.test(request.headers.get("accept-encoding") ?? "");
}

function compress(request: Request, response: Response): Response {
  // Tell caches the body varies by encoding whether or not we compress this
  // one, so a client that can't take gzip is never handed a gzipped copy.
  const headers = new Headers(response.headers);
  const vary = headers.get("vary");
  if (!vary) headers.set("vary", "accept-encoding");
  else if (!/\baccept-encoding\b/i.test(vary)) headers.set("vary", `${vary}, accept-encoding`);

  const unchanged = () =>
    new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });

  if (typeof CompressionStream === "undefined") return unchanged();
  if (!wantsGzip(request)) return unchanged();
  if (!response.body) return unchanged();
  if (response.headers.has("content-encoding")) return unchanged();
  if (!COMPRESSIBLE.test(response.headers.get("content-type") ?? "")) return unchanged();

  // Only when the length is known and small — a streamed response has none,
  // and those are the big ones we most want compressed.
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > 0 && declared < MIN_COMPRESS_BYTES)
    return unchanged();

  headers.set("content-encoding", "gzip");
  // The compressed body is a different length, and we don't know it up front.
  headers.delete("content-length");

  return new Response(response.body.pipeThrough(new CompressionStream("gzip")), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return compress(request, await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
