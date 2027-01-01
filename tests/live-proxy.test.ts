import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it } from "vitest";
import { previewResponseHeaders, startLiveProxy } from "../src/core/previews/live-proxy";

const stops: (() => void)[] = [];

afterEach(() => {
  while (stops.length) stops.pop()?.();
});

it("strips framing and HTTPS upgrade headers from a live preview response", () => {
  expect(
    previewResponseHeaders({
      "content-type": "text/html",
      "x-frame-options": "DENY",
      "strict-transport-security": "max-age=31536000",
      "content-security-policy": "default-src 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
    }),
  ).toEqual({
    "content-type": "text/html",
    "content-security-policy": "default-src 'self'",
  });
});

it("lets a live preview be framed when the app denies framing", async () => {
  const app = http.createServer((_req, res) => {
    res.writeHead(200, {
      "content-type": "text/plain; charset=utf-8",
      "x-frame-options": "DENY",
      "content-security-policy": "default-src 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
      location: `http://127.0.0.1:${(app.address() as AddressInfo).port}/next`,
    });
    res.end("preview");
  });
  await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
  stops.push(() => app.close());
  const target = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  const proxy = await startLiveProxy(target);
  stops.push(() => proxy.stop());

  const direct = await fetch(target, { redirect: "manual" });
  expect(direct.headers.get("x-frame-options")).toBe("DENY");

  const live = await fetch(proxy.url + "/", { redirect: "manual" });
  expect(await live.text()).toBe("preview");
  expect(live.headers.get("x-frame-options")).toBeNull();
  expect(live.headers.get("content-security-policy")).toBe("default-src 'self'");
  expect(live.headers.get("location")).toBe(`${proxy.url}/next`);
});
