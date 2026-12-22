import { safeFetch } from '../network/fetch.js';
import type { SearchProvider } from './types.js';

// TinySearch (TinyFish): GET with the key in X-API-Key. There is no count
// parameter; one page comes back, so results are cut to numResults here.
// No location or language is sent, so results use the US/English default.
const SEARCH_URL = 'https://api.search.tinyfish.ai';
const MAX_RESULTS = 10;
const MAX_QUERY_CHARS = 2000;
// Lets TinyFish tell this integration's traffic apart.
const CLIENT_NAME = 'pi-archimedes';

/**
 * Opt-in only: picked by `provider: "tinyfish"` or `defaultProvider`, never
 * by the auto chain, so setting a key changes nothing for anyone who does not
 * ask for it.
 */
export const TinyFishProvider: SearchProvider = {
  id: 'tinyfish',
  name: 'TinyFish',
  isAvailable: (config) => !!(config.tinyfishApiKey || process.env.TINYFISH_API_KEY),
  search: async (query, options, config) => {
    const apiKey = (config.tinyfishApiKey ?? process.env.TINYFISH_API_KEY)?.trim();
    if (!apiKey) throw new Error('TinyFish API Key not configured');
    // Refuse a malformed key here so no error message can carry it.
    if (!/^[!-~]+$/.test(apiKey)) throw new Error('TinyFish API Key contains invalid characters');

    const numResults = Math.min(Math.max(options.numResults ?? 5, 1), MAX_RESULTS);
    const params = new URLSearchParams({ query: query.slice(0, MAX_QUERY_CHARS) });
    const response = await safeFetch(
      `${SEARCH_URL}?${params}`,
      {
        headers: {
          'X-API-Key': apiKey,
          'X-TF-Client-Name': CLIENT_NAME,
          'Accept': 'application/json'
        }
      },
      { proxy: options.proxy, signal: options.signal },
    );

    if (!response.ok) {
      // Error bodies are `{ error: { code, message } }`; fall back to the
      // status text when the body is missing or not JSON.
      let message = response.statusText;
      try {
        const body = await response.json();
        if (typeof body?.error?.message === 'string' && body.error.message) message = body.error.message;
      } catch {}
      throw new Error(`[tinyfish] error: ${response.status} ${message}`);
    }

    const data = await response.json();
    return (Array.isArray(data?.results) ? data.results : [])
      .filter((r: any) => typeof r?.url === 'string' && r.url)
      .slice(0, numResults)
      .map((r: any) => ({
        url: r.url,
        title: typeof r.title === 'string' ? r.title : '',
        snippet: typeof r.snippet === 'string' ? r.snippet : '',
        ...(typeof r.date === 'string' && r.date && { publishedDate: r.date }),
      }));
  }
};
