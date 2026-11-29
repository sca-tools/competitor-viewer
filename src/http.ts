/**
 * Requests to the WCA website API go through one small queue: it throttles bursts
 * (about 10 quick requests in a row get 429 Too Many Requests) and retries rate-limited requests.
 */
import { cached, type CacheOptions } from "./cache";

export const WCA_SITE = "https://www.worldcubeassociation.org";
export const WCA_API = `${WCA_SITE}/api`;

const MAX_CONCURRENT = 3;
const RETRIES = 4;

let active = 0;
const waiting: (() => void)[] = [];

async function slot(): Promise<() => void> {
  if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  return () => {
    active--;
    waiting.shift()?.();
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function wcaFetch(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const release = await slot();
    let res: Response;
    try {
      res = await fetch(url);
    } finally {
      release();
    }
    if (res.status !== 429 || attempt >= RETRIES) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 1500 * 2 ** attempt);
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    super(`${status} ${url}`);
  }
}

/** GET a WCA API URL as JSON; throws HttpError on a non-2xx answer. */
export async function wcaJson<T>(url: string): Promise<T> {
  const res = await wcaFetch(url);
  if (!res.ok) throw new HttpError(res.status, url);
  return res.json();
}

const jsonCache = cached((url: string) => wcaJson<unknown>(url));

/** wcaJson through the shared cache (see cache.ts): reused for 10 minutes unless `newerThan` says otherwise, last value served on failure. */
export const cachedWcaJson = <T>(url: string, options?: CacheOptions): Promise<T> => jsonCache(url, options) as Promise<T>;
