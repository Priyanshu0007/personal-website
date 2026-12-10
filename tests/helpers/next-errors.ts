/**
 * Matchers for the control-flow errors thrown by `notFound()` and
 * `redirect()` from `next/navigation`.
 *
 *   await expect(Page({ params })).rejects.toSatisfy(isNotFoundError);
 *   await expect(Page()).rejects.toSatisfy(isRedirectTo("/admin/login"));
 */

function digestOf(error: unknown): string {
  if (typeof error === "object" && error !== null && "digest" in error) {
    return String((error as { digest: unknown }).digest);
  }
  return "";
}

export function isNotFoundError(error: unknown): boolean {
  return digestOf(error) === "NEXT_HTTP_ERROR_FALLBACK;404";
}

export function isRedirectTo(path: string) {
  return (error: unknown): boolean => {
    const [kind, , target] = digestOf(error).split(";");
    return kind === "NEXT_REDIRECT" && target === path;
  };
}
