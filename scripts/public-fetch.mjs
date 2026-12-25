// The requests of the data build (scripts/data.mjs) to the public APIs of GitHub and npm: they carry the workflow's token
// when there is one, ask again when the answer is not good, and say what failed. A shared runner without a token hits
// GitHub's rate limit, and the failure used to empty a part of the site in silence
// (docs/specs/operations/data-pipeline.md R23a).

const API = "https://api.github.com";
const HOPS = 3;
const REDIRECTS = new Set([301, 302, 307, 308]);
const isApi = (url) => URL.canParse(url) && new URL(url).origin === API;

/** An error as text that never quotes a header: undici puts the value of a wrong one in its message. */
const nameOf = (error) => (error?.name === "TimeoutError" ? "no answer in time" : String(error?.cause?.code ?? error?.name ?? "error"));

/**
 * A `fetch` for the readers of data.mjs. `token` goes only to https://api.github.com, in the header, and a redirect of
 * that API is followed only inside it. An answer that is not good (an error, a time out, a status other than 2xx, a body that
 * is not JSON) is asked again after each wait of `waits`; a 404 is final. `failed` maps the address that got no good answer to
 * the reason, already told to `warn`.
 */
export function publicFetch({ fetch = globalThis.fetch, token = "", waits = [], ms = 5000, wait = (t) => new Promise((r) => setTimeout(r, t)), warn = console.warn } = {}) {
  const failed = new Map();
  let secret = String(token ?? "").trim();

  async function ask(url, init) {
    const headers = { ...init.headers };
    if (secret && isApi(url) && !headers.authorization) headers.authorization = `Bearer ${secret}`;
    const signal = AbortSignal.timeout(ms);
    let at = url;
    for (let hop = 0; ; hop++) {
      const r = await fetch(at, { ...init, headers, signal, ...(isApi(url) ? { redirect: "manual" } : {}) });
      if (!isApi(url) || !REDIRECTS.has(r.status)) return r;
      const next = new URL(r.headers?.get("location") ?? "", at).href;
      if (hop === HOPS || !isApi(next)) return r;
      at = next;
    }
  }

  async function get(url, init = {}) {
    let reason = "";
    let status = 0;
    for (let i = 0; ; i++) {
      status = 0;
      try {
        let r = await ask(url, init);
        // A token of this computer that is no longer good: the public data is read without it, as before.
        if (r.status === 401 && secret && !init.headers?.authorization) {
          secret = "";
          r = await ask(url, init);
        }
        status = r.status;
        if (r.ok) {
          const value = await r.json();
          return { ok: true, status, json: async () => value };
        }
        reason = `HTTP ${status}`;
      } catch (e) {
        reason = e instanceof SyntaxError ? "an answer that is not JSON" : nameOf(e);
      }
      if (status === 404 || i >= waits.length) break;
      await wait(waits[i]);
    }
    failed.set(url, reason);
    warn(`${url}: ${reason}.`);
    return { ok: false, status, json: async () => null };
  }
  return { fetch: get, failed };
}

/**
 * What the site would lose with these answers, as `[what, reason]`: the releases of /news, the people of /community and the
 * terminal commands of the home page. Stars and Discussions are not here: the page asks for the stars again in the
 * browser, and the links of the Discussions have a default.
 */
export function missingParts({ releases, contributors, version }, failed) {
  const why = (part) => [...failed].find(([url]) => url.includes(part))?.[1] ?? "an answer with nothing to show";
  const npm = [...failed].find(([url]) => url.startsWith("https://registry.npmjs.org/"));
  return [
    ...(releases.length ? [] : [["the releases of the news page", why("/releases")]]),
    ...(contributors ? [] : [["the contributors of the community page", why("/contributors")]]),
    ...(!version && npm ? [["the npm version of the terminal commands", npm[1]]] : []),
  ];
}