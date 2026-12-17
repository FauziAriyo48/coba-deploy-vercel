export const GRADE_SUBJECTS = [
  { key: "aqidah", label: "Aqidah & Ilmu Agama", shortLabel: "Aqidah" },
  { key: "bahasaArab", label: "Bahasa Arab Intensif", shortLabel: "B. Arab" },
  {
    key: "matematikaSains",
    label: "Matematika & Sains",
    shortLabel: "Matematika",
  },
  { key: "bahasaInggris", label: "Bahasa Inggris", shortLabel: "B. Inggris" },
  { key: "fisika", label: "Fisika", shortLabel: "Fisika" },
  { key: "kimia", label: "Kimia", shortLabel: "Kimia" },
  { key: "biologi", label: "Biologi", shortLabel: "Biologi" },
] as const;

export type SubjectKey = (typeof GRADE_SUBJECTS)[number]["key"];
export type SubjectScores = Record<SubjectKey, number>;

export type StudentGrade = {
  id: string;
  nis: string;
  studentName: string;
  scores: SubjectScores;
};
