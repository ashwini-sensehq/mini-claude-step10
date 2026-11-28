import type { Tool } from "./types.js";

const MAX_CHARS = 15_000;
const TIMEOUT_MS = 15_000;
const UA = "Mozilla/5.0 (compatible; mini-claude/0.1)";

/** Crude HTML -> text. (Real Claude Code converts to markdown; this is the "mini".) */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

/** Block obvious internal targets: a model-chosen URL must not reach localhost / private networks. */
function assertPublicHttpUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error(`Invalid URL: ${raw}`); }
  if (!/^https?:$/.test(u.protocol)) throw new Error(`Only http(s) URLs are allowed (got ${u.protocol})`);
  const h = u.hostname;
  if (h === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h === "::1" || h.endsWith(".local"))
    throw new Error(`Refusing to fetch private/local address: ${h}`);
  return u;
}

export const webFetch: Tool = {
  name: "web_fetch",
  readOnly: false, // network access leaves the machine -> goes through permissions
  description: "Fetch a public web page by URL and return its text content (HTML is converted to plain text).",
  input_schema: {
    type: "object",
    properties: { url: { type: "string", description: "Full http(s) URL" } },
    required: ["url"],
  },
  async run({ url }) {
    const u = assertPublicHttpUrl(url);
    const res = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
    const type = res.headers.get("content-type") ?? "";
    const raw = await res.text();
    const text = /html/i.test(type) ? htmlToText(raw) : raw;
    return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n\n[truncated: ${text.length - MAX_CHARS} more chars]` : text || "(empty page)";
  },
};

/** Pluggable backends: Brave Search if BRAVE_API_KEY is set, else keyless Wikipedia (demo fallback). */
async function searchBrave(query: string, key: string): Promise<string[]> {
  const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=8`, {
    headers: { "X-Subscription-Token": key, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Brave search failed: HTTP ${res.status}`);
  const data: any = await res.json();
  return (data.web?.results ?? []).map((r: any) => `${r.title}\n   ${r.url}\n   ${htmlToText(r.description ?? "")}`);
}

async function searchWikipedia(query: string): Promise<string[]> {
  const res = await fetch(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=8&srsearch=${encodeURIComponent(query)}`,
    { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (!res.ok) throw new Error(`Wikipedia search failed: HTTP ${res.status}`);
  const data: any = await res.json();
  return (data.query?.search ?? []).map(
    (r: any) => `${r.title}\n   https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}\n   ${htmlToText(r.snippet)}`,
  );
}

export const webSearch: Tool = {
  name: "web_search",
  readOnly: false,
  description: "Search the web. Returns results (title, URL, snippet). Follow up with web_fetch to read a result.",
  input_schema: {
    type: "object",
    properties: { query: { type: "string" } },
    required: ["query"],
  },
  async run({ query }) {
    const key = process.env.BRAVE_API_KEY;
    const hits = key ? await searchBrave(query, key) : await searchWikipedia(query);
    const source = key ? "Brave" : "Wikipedia only (set BRAVE_API_KEY for full web search)";
    if (!hits.length) return `No results for "${query}" [source: ${source}]. Try different keywords.`;
    return hits.map((h, i) => `${i + 1}. ${h}`).join("\n\n") + `\n\n[source: ${source}]`;
  },
};
