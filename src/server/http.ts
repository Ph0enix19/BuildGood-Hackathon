import "server-only";

export function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function invalid() {
  return json({ error: "invalid_input" }, 400);
}

export async function withStorage(action: () => Promise<Response>) {
  try {
    return await action();
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
}
