export type EntryPayload = {
  id?: string;
  name: string;
  email: string;
  notes: string;
};

type ParseEntryResult = {
  payload: EntryPayload | null;
  error?: string;
};

export function isValidEntryId(id: string): boolean {
  if (id.length === 0 || id.length > 128) return false;
  if (id === "." || id === "..") return false;
  if (id.includes("/") || id.includes("\\") || /\s/.test(id)) return false;
  return true;
}

export function parseEntryPayload(value: unknown): ParseEntryResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { payload: null, error: "Format data tidak valid." };
  }

  const record = value as Record<string, unknown>;
  const id = record.id;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const email = typeof record.email === "string" ? record.email.trim() : "";
  const notes =
    record.notes === undefined
      ? ""
      : typeof record.notes === "string"
        ? record.notes.trim()
        : null;

  if (id !== undefined && (typeof id !== "string" || !isValidEntryId(id))) {
    return { payload: null, error: "ID data tidak valid." };
  }
  if (!name || name.length > 100) {
    return { payload: null, error: "Nama wajib diisi dan maksimal 100 karakter." };
  }
  if (
    !email ||
    email.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return {
      payload: null,
      error: "Email wajib diisi dengan format valid dan maksimal 120 karakter.",
    };
  }
  if (notes === null || notes.length > 500) {
    return { payload: null, error: "Catatan maksimal 500 karakter." };
  }

  return {
    payload: {
      ...(typeof id === "string" ? { id } : {}),
      name,
      email,
      notes,
    },
  };
}
