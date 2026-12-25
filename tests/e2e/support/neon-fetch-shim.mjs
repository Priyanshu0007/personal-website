/**
 * Preloaded into the Next.js E2E server (`node --import`), never into the
 * real app.
 *
 * The Neon serverless driver always sends queries to
 * `https://api.<host>/sql`. This shim reroutes those requests to the local
 * mock services (E2E_NEON_ENDPOINT). The build also fetches the resume
 * (NEXT_PUBLIC_RESUME_URL) to draw its preview; that comes from the mock
 * services too (E2E_RESUME_ENDPOINT). Every other request goes through
 * unchanged. It needs no change to the app's code.
 */
const endpoint = process.env.E2E_NEON_ENDPOINT;
const resumeEndpoint = process.env.E2E_RESUME_ENDPOINT;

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
    if (resumeEndpoint && url === process.env.NEXT_PUBLIC_RESUME_URL) {
      return realFetch(resumeEndpoint, init);
    }
    return realFetch(input, init);
  };
}
