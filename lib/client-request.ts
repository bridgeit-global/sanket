export class RequestError extends Error {}

/** JSON request to our own API. A failure carries the API's error code. */
export async function requestJson<T>(url: string, body?: unknown): Promise<T> {
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined || form ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(json?.error ?? 'failed');
  return json as T;
}
