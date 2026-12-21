export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "ApiError";
  }
}

export type Profile = {
  id: string;
  display_name: string;
  preferred_language: string;
  role: "resident" | "verifier" | "coordinator" | "admin" | "authority";
  created_at: string;
};

export async function apiData<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
    headers,
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const body = payload && typeof payload === "object" ? payload as { error?: { message?: string; code?: string } } : null;
    throw new ApiError(body?.error?.message ?? `Request failed (${response.status}).`, response.status, body?.error?.code);
  }
  if (payload && typeof payload === "object" && "data" in payload) return (payload as { data: T }).data;
  return payload as T;
}

export function isOperator(role: Profile["role"] | undefined): boolean {
  return role === "coordinator" || role === "admin" || role === "authority";
}

export function isVerifier(role: Profile["role"] | undefined): boolean {
  return role === "verifier" || isOperator(role);
}

export function formatDate(value?: string | null): string {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not provided" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
