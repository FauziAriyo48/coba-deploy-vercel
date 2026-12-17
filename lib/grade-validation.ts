import { isValidEntryId } from "@/lib/entry-validation";
import {
  GRADE_SUBJECTS,
  type StudentGrade,
  type SubjectScores,
} from "@/types/grade";

export type GradePayload = Omit<StudentGrade, "id">;

type ParseGradeResult = {
  payload: GradePayload | null;
  error?: string;
};

export function isValidDocumentId(id: string): boolean {
  return isValidEntryId(id);
}

export function isValidScore(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

export function calculateAverageScore(scores: SubjectScores): number {
  const total = GRADE_SUBJECTS.reduce(
    (sum, subject) => sum + scores[subject.key],
    0,
  );
  return total / GRADE_SUBJECTS.length;
}

export function isStudentGrade(value: unknown): value is StudentGrade {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== "string" ||
    typeof record.nis !== "string" ||
    typeof record.studentName !== "string" ||
    typeof record.scores !== "object" ||
    record.scores === null ||
    Array.isArray(record.scores)
  ) {
    return false;
  }

  const scores = record.scores as Record<string, unknown>;
  return GRADE_SUBJECTS.every((subject) => isValidScore(scores[subject.key]));
}

export function parseGradePayload(value: unknown): ParseGradeResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { payload: null, error: "Format data nilai tidak valid." };
  }

  const record = value as Record<string, unknown>;
  const nis = typeof record.nis === "string" ? record.nis.trim() : "";
  const studentName =
    typeof record.studentName === "string" ? record.studentName.trim() : "";

  if (!nis || nis.length > 30 || !/^[A-Za-z0-9.-]+$/.test(nis)) {
    return {
      payload: null,
      error:
        "NIS wajib diisi (maksimal 30 karakter: huruf, angka, titik, atau tanda hubung).",
    };
  }

  if (!studentName || studentName.length > 100) {
    return {
      payload: null,
      error: "Nama siswa wajib diisi dan maksimal 100 karakter.",
    };
  }

  if (
    typeof record.scores !== "object" ||
    record.scores === null ||
    Array.isArray(record.scores)
  ) {
    return { payload: null, error: "Nilai mata pelajaran tidak valid." };
  }

  const rawScores = record.scores as Record<string, unknown>;
  const parsedScores = {} as SubjectScores;

  for (const subject of GRADE_SUBJECTS) {
    const score = rawScores[subject.key];
    if (!isValidScore(score)) {
      return {
        payload: null,
        error: `Nilai ${subject.label} harus berupa angka antara 0 sampai 100.`,
      };
    }
    parsedScores[subject.key] = Math.round(score * 100) / 100;
  }

  return {
    payload: {
      nis,
      studentName,
      scores: parsedScores,
    },
  };
}
