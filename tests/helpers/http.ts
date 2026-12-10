/**
 * Helpers for calling Next.js Route Handlers directly.
 *
 *   const res = await POST(jsonRequest("/api/auth/send-otp", { email }));
 *   expect(await readJson(res)).toEqual({ ok: true });
 */
import { NextRequest } from "next/server";

const BASE_URL = "http://localhost:3000";

export function jsonRequest(
  path: string,
  body: unknown,
  init: RequestInit = {}
) {
  return new NextRequest(new URL(path, BASE_URL), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  } as ConstructorParameters<typeof NextRequest>[1]);
}

export function getRequest(path: string) {
  return new NextRequest(new URL(path, BASE_URL));
}

/** Route context for dynamic segments, e.g. `routeParams({ slug: "x" })`. */
export function routeParams<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

export async function readJson<T = unknown>(response: Response): Promise<T> {
  return (await response.json()) as T;
}
