import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createClient, USER_AGENT } from "./http.ts";

describe("gentle HTTP client", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it("spaces consecutive requests by minDelayMs, sends honest User-Agent, and caches on disk", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "ga-http-"));
    dirs.push(cacheDir);
    const sleeps: number[] = [];
    const seenHeaders: string[] = [];
    let calls = 0;

    const client = createClient({
      cacheDir,
      minDelayMs: 300,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: async (_url, init) => {
        calls++;
        const ua = new Headers(init?.headers).get("user-agent") ?? "";
        seenHeaders.push(ua);
        return new Response(JSON.stringify({ ok: calls }), { status: 200 });
      },
    });

    const a = await client.getJson<{ ok: number }>("https://api.gatcg.com/a");
    const b = await client.getJson<{ ok: number }>("https://api.gatcg.com/b");
    const aAgain = await client.getJson<{ ok: number }>("https://api.gatcg.com/a");

    expect(a).toEqual({ ok: 1 });
    expect(b).toEqual({ ok: 2 });
    expect(aAgain).toEqual({ ok: 1 });
    expect(calls).toBe(2);
    expect(seenHeaders).toEqual([USER_AGENT, USER_AGENT]);
    expect(sleeps.length).toBeGreaterThanOrEqual(1);
    expect(sleeps[0]).toBeGreaterThanOrEqual(1);
  });

  it("stops immediately without retrying on HTTP 403 or 401 refusal", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "ga-http-refuse-"));
    dirs.push(cacheDir);
    let calls = 0;
    const client = createClient({
      cacheDir,
      minDelayMs: 0,
      sleep: async () => {},
      fetchImpl: async () => {
        calls++;
        return new Response("Forbidden", { status: 403 });
      },
    });

    await expect(client.getJson("https://api.gatcg.com/refused")).rejects.toThrow(
      /403/,
    );
    expect(calls).toBe(1);
  });

  it("retries transient 429 and 503 with exponential backoff and Retry-After", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "ga-http-retry-"));
    dirs.push(cacheDir);
    const sleeps: number[] = [];
    let calls = 0;
    const client = createClient({
      cacheDir,
      minDelayMs: 0,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: async () => {
        calls++;
        if (calls === 1) {
          return new Response("Too Many Requests", {
            status: 429,
            headers: { "Retry-After": "2" },
          });
        }
        if (calls === 2) {
          return new Response("Service Unavailable", { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });

    const data = await client.getJson<{ ok: boolean }>(
      "https://api.gatcg.com/retry",
    );
    expect(data).toEqual({ ok: true });
    expect(calls).toBe(3);
    expect(sleeps).toEqual([2000, 3000]);
  });

  it("stops on a repeated 429 in the same run, also for another URL", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "ga-http-429-"));
    dirs.push(cacheDir);
    const sleeps: number[] = [];
    let calls = 0;
    const client = createClient({
      cacheDir,
      minDelayMs: 0,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: async () => {
        calls++;
        return calls === 2
          ? new Response("{}", { status: 200 })
          : new Response("Too Many Requests", {
              status: 429,
              headers: { "Retry-After": "0" },
            });
      },
    });

    await client.getJson("https://api.gatcg.com/a");
    await expect(client.getJson("https://api.gatcg.com/b")).rejects.toThrow(
      /repeated HTTP 429; stopping/,
    );
    expect(calls).toBe(3);
    expect(sleeps).toEqual([1000]);
  });
});
