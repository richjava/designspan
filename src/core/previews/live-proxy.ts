import http from "node:http";
import type { AddressInfo } from "node:net";
import type { DevServer } from "../../frameworks/types";
import { injectSiteHighlight, SITE_HIGHLIGHT_PATH, SITE_HIGHLIGHT_SCRIPT } from "../site-scope/highlight";

const HOP_BY_HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailers", "transfer-encoding", "upgrade"]);

function relaxCsp(value: string) {
  return value
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !/^frame-ancestors(?:\s|$)/i.test(part) && !/^upgrade-insecure-requests$/i.test(part))
    .join("; ");
}

export function previewResponseHeaders(headers: http.IncomingHttpHeaders): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    const name = key.toLowerCase();
    if (HOP_BY_HOP.has(name) || name === "x-frame-options" || name === "strict-transport-security") continue;
    if (name === "content-security-policy" || name === "content-security-policy-report-only") {
      const relaxed = relaxCsp(Array.isArray(value) ? value.join(", ") : value);
      if (relaxed) out[name] = relaxed;
      continue;
    }
    out[name] = value;
  }
  return out;
}

function rewriteLocation(location: string, target: URL, proxyHost: string | undefined) {
  try {
    const url = new URL(location, target);
    if (url.host !== target.host) return location;
    url.protocol = "http:";
    url.host = proxyHost ?? url.host;
    return url.href;
  } catch {
    return location;
  }
}

function upstreamHeaders(req: http.IncomingMessage, target: URL) {
  const headers: http.OutgoingHttpHeaders = { ...req.headers, host: target.host, "accept-encoding": "identity" };
  if (typeof headers.origin === "string") headers.origin = target.origin;
  if (typeof headers.referer === "string" && URL.canParse(headers.referer)) {
    const referer = new URL(headers.referer);
    if (referer.host === req.headers.host) headers.referer = `${target.origin}${referer.pathname}${referer.search}`;
  }
  return headers;
}

export async function startLiveProxy(targetUrl: string): Promise<DevServer> {
  const target = new URL(targetUrl);
  const server = http.createServer((req, res) => {
    if (req.url === SITE_HIGHLIGHT_PATH) {
      res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
      res.end(SITE_HIGHLIGHT_SCRIPT);
      return;
    }
    const upstream = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: req.url,
        method: req.method,
        headers: upstreamHeaders(req, target),
      },
      (incoming) => {
        const headers = previewResponseHeaders(incoming.headers);
        if (typeof incoming.headers.location === "string") headers.location = rewriteLocation(incoming.headers.location, target, req.headers.host);
        const type = String(incoming.headers["content-type"] ?? "");
        if (!type.includes("text/html")) {
          res.writeHead(incoming.statusCode ?? 502, headers);
          incoming.pipe(res);
          return;
        }
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        incoming.on("end", () => {
          const html = injectSiteHighlight(Buffer.concat(chunks).toString("utf8"));
          headers["content-length"] = Buffer.byteLength(html);
          delete headers["content-encoding"];
          res.writeHead(incoming.statusCode ?? 502, headers);
          res.end(html);
        });
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      res.end("The live preview server is not reachable.");
    });
    req.pipe(upstream);
  });

  server.on("upgrade", (req, socket, head) => {
    const upstream = http.request({
      hostname: target.hostname,
      port: target.port,
      path: req.url,
      method: req.method,
      headers: upstreamHeaders(req, target),
    });
    upstream.on("upgrade", (incoming, upstreamSocket, upstreamHead) => {
      const lines = [`HTTP/1.1 ${incoming.statusCode ?? 101} ${incoming.statusMessage ?? "Switching Protocols"}`];
      for (let i = 0; i < incoming.rawHeaders.length; i += 2) lines.push(`${incoming.rawHeaders[i]}: ${incoming.rawHeaders[i + 1]}`);
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (upstreamHead.length) socket.write(upstreamHead);
      if (head.length) upstreamSocket.write(head);
      upstreamSocket.pipe(socket);
      socket.pipe(upstreamSocket);
      const close = () => {
        socket.destroy();
        upstreamSocket.destroy();
      };
      socket.on("error", close);
      upstreamSocket.on("error", close);
    });
    upstream.on("error", () => socket.destroy());
    upstream.end();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
