import "server-only";

import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getFirebaseAdminFirestore } from "@/lib/firebase-admin";
import { isValidScore } from "@/lib/grade-validation";
import {
  GRADE_SUBJECTS,
  type StudentGrade,
  type SubjectScores,
} from "@/types/grade";

export function serializeGrade(snapshot: DocumentSnapshot): StudentGrade {
  const data = snapshot.data();
  if (
    !data ||
    typeof data.nis !== "string" ||
    typeof data.studentName !== "string" ||
    typeof data.scores !== "object" ||
    data.scores === null ||
    Array.isArray(data.scores)
  ) {
    throw new Error(`Firestore grade ${snapshot.id} has an invalid shape.`);
  }

  const rawScores = data.scores as Record<string, unknown>;
  const scores = {} as SubjectScores;

  for (const subject of GRADE_SUBJECTS) {
    const score = rawScores[subject.key];
    if (!isValidScore(score)) {
      throw new Error(
        `Firestore grade ${snapshot.id} has an invalid score for ${subject.key}.`,
      );
    }
    scores[subject.key] = score;
  }

  return {
    id: snapshot.id,
    nis: data.nis,
    studentName: data.studentName,
    scores,
  };
}

export async function hasDuplicateNis(
  nis: string,
  excludeId?: string,
): Promise<boolean> {
  const existing = await getFirebaseAdminFirestore()
    .collection("grades")
    .where("nis", "==", nis)
    .limit(2)
    .get();

  return existing.docs.some((doc) => doc.id !== excludeId);
}
