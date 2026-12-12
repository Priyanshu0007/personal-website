/**
 * Preloaded into the Next.js E2E server (`node --import`), never into the
 * real app.
 *
 * The Neon serverless driver always sends queries to
 * `https://api.<host>/sql`. This shim reroutes those requests to the local
 * mock services (E2E_NEON_ENDPOINT) and lets every other request through
 * unchanged. It needs no change to the app's database code.
 */
const endpoint = process.env.E2E_NEON_ENDPOINT;

if (endpoint && !globalThis.__e2eNeonShim) {
  globalThis.__e2eNeonShim = true;
  const realFetch = globalThis.fetch;

  const urlOf = (input) =>
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input?.url;

  const hasNeonHeader = (headers) => {
    if (!headers) return false;
    if (headers instanceof Headers)
      return headers.has("Neon-Connection-String");
    if (Array.isArray(headers)) {
      return headers.some(
        ([key]) => key.toLowerCase() === "neon-connection-string"
      );
    }
    return Object.keys(headers).some(
      (key) => key.toLowerCase() === "neon-connection-string"
    );
  };

  globalThis.fetch = function e2eFetch(input, init) {
    const url = urlOf(input) ?? "";
    if (/^https:\/\/[^/]+\/sql$/.test(url) && hasNeonHeader(init?.headers)) {
      return realFetch(endpoint, init);
    }
    return realFetch(input, init);
  };
}
