const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { token?: string; plantId?: string | number } = {}
): Promise<T> {
  const { token, plantId, headers, body, ...rest } = options;
  const h = new Headers(headers);
  if (token) h.set("Authorization", `Bearer ${token}`);
  if (plantId !== undefined && plantId !== "") h.set("x-plant-id", String(plantId));
  if (!(body instanceof FormData) && body !== undefined && !h.has("Content-Type")) {
    h.set("Content-Type", "application/json");
  }
  const res = await fetch(`${API_URL}${path}`, { ...rest, headers: h, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, json?.message || `Request gagal (${res.status})`);
  }
  return json;
}
