import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export const USER_AGENT = "ga-cli/0.1 (card-catalog-sync)";
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const BACKOFF_MS = [1000, 3000, 9000];

export interface ClientOptions {
  cacheDir?: string;
  minDelayMs?: number;
  refresh?: boolean;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export function defaultCacheDir(): string {
  return (
    process.env.GA_CACHE_DIR ||
    join(
      process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
      "ga-cli",
      "http",
    )
  );
}

function cachePath(cacheDir: string, url: string): string {
  const hash = createHash("sha256").update(url).digest("hex");
  return join(cacheDir, `${hash}.json`);
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const secs = Number(header);
  if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - Date.now());
  return null;
}

export function createClient(opts: ClientOptions = {}) {
  const cacheDir = opts.cacheDir ?? defaultCacheDir();
  const minDelayMs = opts.minDelayMs ?? 300;
  const refresh = opts.refresh ?? false;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let lastRequestAt = 0;
  let rateLimited = false;
  let queue: Promise<unknown> = Promise.resolve();

  async function fetchOnce(url: string): Promise<string> {
    if (!refresh) {
      const file = cachePath(cacheDir, url);
      if (existsSync(file)) {
        return readFile(file, "utf8");
      }
    }

    if (lastRequestAt > 0 && minDelayMs > 0) {
      const wait = minDelayMs - (Date.now() - lastRequestAt);
      if (wait > 0) await sleep(wait);
    }

    for (let attempt = 0; ; attempt++) {
      lastRequestAt = Date.now();
      let res: Response;
      try {
        res = await fetchImpl(url, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/json",
          },
        });
      } catch (err) {
        if (attempt >= BACKOFF_MS.length) throw err;
        await sleep(BACKOFF_MS[attempt]);
        continue;
      }

      if (res.ok) {
        const text = await res.text();
        await mkdir(cacheDir, { recursive: true });
        await writeFile(cachePath(cacheDir, url), text, "utf8");
        return text;
      }

      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `GET ${url} refused with HTTP ${res.status}; stopping without retry`,
        );
      }

      if (res.status === 429) {
        if (rateLimited) {
          throw new Error(`GET ${url} got a repeated HTTP 429; stopping`);
        }
        rateLimited = true;
      }

      if (RETRY_STATUSES.has(res.status) && attempt < BACKOFF_MS.length) {
        const retryAfter =
          res.status === 429
            ? parseRetryAfter(res.headers.get("retry-after"))
            : null;
        await sleep(Math.max(retryAfter ?? 0, BACKOFF_MS[attempt]));
        continue;
      }

      throw new Error(`GET ${url} failed with HTTP ${res.status}`);
    }
  }

  return {
    getJson<T>(url: string): Promise<T> {
      const next = queue.then(() => fetchOnce(url));
      queue = next.catch(() => {});
      return next.then((text) => JSON.parse(text) as T);
    },
  };
}
