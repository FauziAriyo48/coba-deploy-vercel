import type { DocumentSnapshot } from "firebase-admin/firestore";
import type { Entry } from "@/types/entry";

export function serializeEntry(snapshot: DocumentSnapshot): Entry {
  const data = snapshot.data();
  if (
    !data ||
    typeof data.name !== "string" ||
    typeof data.email !== "string" ||
    typeof data.notes !== "string"
  ) {
    throw new Error(`Firestore entry ${snapshot.id} has an invalid shape.`);
  }

  return {
    id: snapshot.id,
    name: data.name,
    email: data.email,
    notes: data.notes,
  };
}

export function isAlreadyExistsError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }

  return error.code === 6 || error.code === "already-exists";
}

export function isNotFoundError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }

  return error.code === 5 || error.code === "not-found";
}
