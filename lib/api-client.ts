export class UnauthorizedError extends Error {
  constructor() {
    super("Sesi admin tidak valid. Silakan login kembali.");
  }
}

export async function readJsonSafely(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function getApiError(value: unknown, fallback: string): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function handleUnauthorized(
  response: Response,
  onUnauthorized?: () => void,
) {
  if (response.status === 401) {
    onUnauthorized?.();
    throw new UnauthorizedError();
  }
}
