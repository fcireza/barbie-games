// Shared HTTP client for the collectors: identifies itself and fails on non-2xx responses.
const USER_AGENT = 'barbie-games-catalog/0.1 (open-source game catalog)';

export async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...options.headers },
  });
  if (!response.ok) throw new Error(`GET ${url} failed: ${response.status} ${response.statusText}`);
  return response.json();
}
