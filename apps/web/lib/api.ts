export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!response.ok) {
    const payload: { detail?: unknown } = await response.json().catch(() => ({}));
    const detail = payload?.detail;
    const firstIssue = Array.isArray(detail) ? detail[0]?.msg : undefined;
    throw new Error(typeof detail === "string" && detail ? detail
      : typeof firstIssue === "string" ? firstIssue
      : response.statusText || "Request failed");
  }
  return response.json();
}

export const demoWorkspaceId = "demo-ai-product-launch";
