"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import {
  getApiError,
  getErrorMessage,
  handleUnauthorized,
  readJsonSafely,
  UnauthorizedError,
} from "@/lib/api-client";
import {
  calculateAverageScore,
  isStudentGrade,
  isValidScore,
} from "@/lib/grade-validation";
import {
  GRADE_SUBJECTS,
  type StudentGrade,
  type SubjectKey,
  type SubjectScores,
} from "@/types/grade";

type ScoreInputs = Record<SubjectKey, string>;

function createEmptyScoreInputs(): ScoreInputs {
  return Object.fromEntries(
    GRADE_SUBJECTS.map((subject) => [subject.key, ""]),
  ) as ScoreInputs;
}

function scoresToInputs(scores: SubjectScores): ScoreInputs {
  return Object.fromEntries(
    GRADE_SUBJECTS.map((subject) => [subject.key, String(scores[subject.key])]),
  ) as ScoreInputs;
}

function formatScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function getAverageTone(average: number): string {
  if (average >= 85) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (average >= 75) return "bg-blue-50 text-blue-700 border-blue-200";
  if (average >= 65) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-red-50 text-red-700 border-red-200";
}

async function fetchGrades(onUnauthorized?: () => void): Promise<StudentGrade[]> {
  const response = await fetch("/api/grades", { cache: "no-store" });
  handleUnauthorized(response, onUnauthorized);
  const result = await readJsonSafely(response);

  if (!response.ok) {
    throw new Error(getApiError(result, "Gagal memuat daftar nilai."));
  }
  if (!Array.isArray(result) || !result.every(isStudentGrade)) {
    throw new Error("Respons daftar nilai dari server tidak valid.");
  }
  return result;
}

async function saveGrade(
  payload: Omit<StudentGrade, "id">,
  id?: string,
  onUnauthorized?: () => void,
): Promise<StudentGrade> {
  const response = await fetch(
    id ? `/api/grades/${encodeURIComponent(id)}` : "/api/grades",
    {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  handleUnauthorized(response, onUnauthorized);
  const result = await readJsonSafely(response);

  if (!response.ok) {
    throw new Error(getApiError(result, "Gagal menyimpan data nilai."));
  }
  if (!isStudentGrade(result)) {
    throw new Error("Respons data nilai dari server tidak valid.");
  }
  return result;
}

async function deleteGrade(
  id: string,
  onUnauthorized?: () => void,
): Promise<void> {
  const response = await fetch(`/api/grades/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  handleUnauthorized(response, onUnauthorized);

  if (!response.ok) {
    const result = await readJsonSafely(response);
    throw new Error(getApiError(result, "Gagal menghapus data nilai."));
  }
}

export default function GradesPage() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nisInputRef = useRef<HTMLInputElement>(null);

  const [grades, setGrades] = useState<StudentGrade[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [databaseStatus, setDatabaseStatus] = useState<
    "loading" | "connected" | "error"
  >("loading");
  const [pageMessage, setPageMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nis, setNis] = useState("");
  const [studentName, setStudentName] = useState("");
  const [scoreInputs, setScoreInputs] = useState<ScoreInputs>(
    createEmptyScoreInputs,
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const result = await fetchGrades(() => router.replace("/login"));
        if (!active) return;
        setGrades(result);
        setDatabaseStatus("connected");
      } catch (error) {
        if (!active || error instanceof UnauthorizedError) return;
        setPageMessage(
          getErrorMessage(error, "Gagal terhubung ke Firestore."),
        );
        setDatabaseStatus("error");
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void initialize();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isFormOpen && !dialog.open) {
      dialog.showModal();
      nisInputRef.current?.focus();
    } else if (!isFormOpen && dialog.open) {
      dialog.close();
    }
  }, [isFormOpen]);

  const filteredGrades = grades.filter((grade) => {
    const search = searchTerm.trim().toLocaleLowerCase("id-ID");
    return (
      grade.nis.toLocaleLowerCase("id-ID").includes(search) ||
      grade.studentName.toLocaleLowerCase("id-ID").includes(search)
    );
  });

  const subjectAverages = GRADE_SUBJECTS.map((subject) => {
    if (grades.length === 0) {
      return { ...subject, average: 0 };
    }
    const total = grades.reduce(
      (sum, grade) => sum + grade.scores[subject.key],
      0,
    );
    return { ...subject, average: total / grades.length };
  });

  const overallAverage =
    grades.length === 0
      ? 0
      : grades.reduce(
          (sum, grade) => sum + calculateAverageScore(grade.scores),
          0,
        ) / grades.length;

  const parsedPreviewScores = GRADE_SUBJECTS.map((subject) =>
    Number(scoreInputs[subject.key]),
  );
  const hasValidPreview = GRADE_SUBJECTS.every((subject, index) => {
    const raw = scoreInputs[subject.key].trim();
    return raw !== "" && isValidScore(parsedPreviewScores[index]);
  });
  const formPreviewAverage = hasValidPreview
    ? parsedPreviewScores.reduce((sum, score) => sum + score, 0) /
      GRADE_SUBJECTS.length
    : null;

  function clearForm() {
    setEditingId(null);
    setNis("");
    setStudentName("");
    setScoreInputs(createEmptyScoreInputs());
    setFormError("");
  }

  function openForm(grade?: StudentGrade) {
    clearForm();
    if (grade) {
      setEditingId(grade.id);
      setNis(grade.nis);
      setStudentName(grade.studentName);
      setScoreInputs(scoresToInputs(grade.scores));
    }
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedNis = nis.trim();
    const trimmedName = studentName.trim();
    if (!trimmedNis || !trimmedName) {
      setFormError("NIS dan nama siswa wajib diisi.");
      return;
    }

    const parsedScores = {} as SubjectScores;
    for (const subject of GRADE_SUBJECTS) {
      const rawValue = scoreInputs[subject.key].trim();
      const numericValue = Number(rawValue);
      if (rawValue === "" || !isValidScore(numericValue)) {
        setFormError(
          `Nilai ${subject.label} harus berupa angka antara 0 sampai 100.`,
        );
        return;
      }
      parsedScores[subject.key] = Math.round(numericValue * 100) / 100;
    }

    setIsSaving(true);
    setFormError("");
    try {
      const savedGrade = await saveGrade(
        {
          nis: trimmedNis,
          studentName: trimmedName,
          scores: parsedScores,
        },
        editingId ?? undefined,
        () => router.replace("/login"),
      );
      setGrades((current) =>
        editingId
          ? current.map((item) => (item.id === editingId ? savedGrade : item))
          : [savedGrade, ...current],
      );
      setDatabaseStatus("connected");
      setPageMessage(
        editingId
          ? "Perubahan nilai berhasil disimpan ke Firestore."
          : "Nilai siswa berhasil disimpan ke Firestore.",
      );
      clearForm();
      setIsFormOpen(false);
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      const message = getErrorMessage(error, "Data nilai gagal disimpan.");
      setFormError(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(grade: StudentGrade) {
    if (!window.confirm(`Hapus nilai ${grade.studentName} (NIS: ${grade.nis})?`)) {
      return;
    }

    try {
      await deleteGrade(grade.id, () => router.replace("/login"));
      setGrades((current) => current.filter((item) => item.id !== grade.id));
      setDatabaseStatus("connected");
      setPageMessage("Data nilai berhasil dihapus dari Firestore.");
      if (editingId === grade.id) clearForm();
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      setPageMessage(getErrorMessage(error, "Data nilai gagal dihapus."));
      setDatabaseStatus("error");
    }
  }

  return (
    <AdminShell
      breadcrumbLabel="Daftar Nilai"
      primaryActionLabel="Tambah nilai"
      onPrimaryAction={() => openForm()}
    >
      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        <section id="overview">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-slate-500">Panel admin</p>
              <h1 className="mt-1 text-2xl font-semibold text-slate-900">
                Daftar nilai siswa
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Kelola NIS dan nilai 7 mata pelajaran untuk setiap siswa.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openForm()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
            >
              <span aria-hidden="true">＋</span>
              Tambah nilai
            </button>
          </div>
        </section>

        {pageMessage && (
          <p
            role={databaseStatus === "error" ? "alert" : "status"}
            className={`rounded-lg border px-4 py-3 text-sm ${
              databaseStatus === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            {pageMessage}
          </p>
        )}

        <section
          aria-label="Ringkasan nilai"
          className="grid gap-4 sm:grid-cols-3"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total siswa</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">
              {grades.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Rata-rata keseluruhan</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">
              {grades.length > 0 ? overallAverage.toFixed(1) : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Status Firestore</p>
            <p className="mt-2 flex items-center gap-2 font-medium text-slate-900">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  databaseStatus === "connected"
                    ? "bg-emerald-500"
                    : databaseStatus === "error"
                      ? "bg-red-500"
                      : "bg-amber-500"
                }`}
              />
              {databaseStatus === "connected"
                ? "Terhubung"
                : databaseStatus === "error"
                  ? "Tidak terhubung"
                  : "Memeriksa..."}
            </p>
          </div>
        </section>

        <section
          aria-label="Rata-rata per mata pelajaran"
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-900">
                Rata-rata 7 mata pelajaran
              </h2>
              <p className="text-sm text-slate-500">
                Ringkasan capaian nilai siswa pada setiap mata pelajaran.
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {subjectAverages.map((subject) => {
              const percentage = Math.max(
                0,
                Math.min(100, subject.average),
              );
              return (
                <div
                  key={subject.key}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-800">
                      {subject.label}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-blue-700">
                      {grades.length > 0 ? subject.average.toFixed(1) : "—"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-blue-600 transition-all duration-300"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section
          id="grades-table"
          className="min-w-0 rounded-lg border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-900">
                Tabel nilai siswa
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {grades.length} siswa tercatat
              </p>
            </div>
            <label className="w-full sm:w-64">
              <span className="sr-only">Cari NIS atau nama siswa</span>
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.currentTarget.value)}
                placeholder="Cari NIS atau nama siswa..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
              />
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">NIS</th>
                  <th className="px-4 py-3 font-medium">Nama Siswa</th>
                  {GRADE_SUBJECTS.map((subject) => (
                    <th
                      key={subject.key}
                      title={subject.label}
                      className="px-3 py-3 text-center font-medium"
                    >
                      {subject.shortLabel}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-center font-medium">
                    Rata-rata
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={GRADE_SUBJECTS.length + 4}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      Memuat daftar nilai...
                    </td>
                  </tr>
                ) : filteredGrades.length === 0 ? (
                  <tr>
                    <td
                      colSpan={GRADE_SUBJECTS.length + 4}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      {grades.length === 0
                        ? "Belum ada data nilai. Tambahkan nilai siswa menggunakan tombol Tambah nilai."
                        : "Data NIS atau nama siswa yang dicari tidak ditemukan."}
                    </td>
                  </tr>
                ) : (
                  filteredGrades.map((grade) => {
                    const average = calculateAverageScore(grade.scores);
                    return (
                      <tr key={grade.id} className="hover:bg-slate-50">
                        <td className="px-4 py-4 font-mono text-xs font-semibold tabular-nums text-slate-700">
                          {grade.nis}
                        </td>
                        <td className="max-w-48 px-4 py-4 font-medium text-slate-900">
                          <span className="block truncate">
                            {grade.studentName}
                          </span>
                        </td>
                        {GRADE_SUBJECTS.map((subject) => (
                          <td
                            key={subject.key}
                            className="px-3 py-4 text-center tabular-nums text-slate-700"
                          >
                            {formatScore(grade.scores[subject.key])}
                          </td>
                        ))}
                        <td className="px-4 py-4 text-center">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${getAverageTone(
                              average,
                            )}`}
                          >
                            {average.toFixed(1)}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-3">
                            <button
                              type="button"
                              onClick={() => openForm(grade)}
                              className="font-medium text-blue-700 hover:text-blue-900"
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(grade)}
                              className="font-medium text-red-600 hover:text-red-800"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="grade-form-title"
        aria-describedby="grade-form-description"
        onClose={() => {
          setIsFormOpen(false);
          clearForm();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setIsFormOpen(false);
          }
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div>
            <h2
              id="grade-form-title"
              className="text-lg font-semibold text-slate-900"
            >
              {editingId ? "Ubah nilai siswa" : "Tambah nilai siswa"}
            </h2>
            <p
              id="grade-form-description"
              className="mt-1 text-sm text-slate-500"
            >
              Isi NIS, nama siswa, dan nilai 0–100 untuk 7 mata pelajaran.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsFormOpen(false)}
            aria-label="Tutup formulir nilai"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
          >
            ×
          </button>
        </div>

        <form className="space-y-5 p-6" onSubmit={handleSubmit}>
          <fieldset
            disabled={isLoading || isSaving}
            className="space-y-5 disabled:opacity-70"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                  htmlFor="nis"
                >
                  NIS <span className="text-red-600">*</span>
                </label>
                <input
                  ref={nisInputRef}
                  id="nis"
                  value={nis}
                  onChange={(event) => setNis(event.currentTarget.value)}
                  maxLength={30}
                  required
                  placeholder="Contoh: 2026001"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
                />
              </div>

              <div>
                <label
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                  htmlFor="studentName"
                >
                  Nama Siswa <span className="text-red-600">*</span>
                </label>
                <input
                  id="studentName"
                  value={studentName}
                  onChange={(event) =>
                    setStudentName(event.currentTarget.value)
                  }
                  maxLength={100}
                  required
                  placeholder="Masukkan nama lengkap siswa"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
                />
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  Nilai 7 Mata Pelajaran
                </h3>
                {formPreviewAverage !== null && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-blue-700">
                    Rata-rata: {formPreviewAverage.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {GRADE_SUBJECTS.map((subject) => (
                  <div key={subject.key}>
                    <label
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                      htmlFor={`score-${subject.key}`}
                    >
                      {subject.label} <span className="text-red-600">*</span>
                    </label>
                    <input
                      id={`score-${subject.key}`}
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      required
                      value={scoreInputs[subject.key]}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        setScoreInputs((current) => ({
                          ...current,
                          [subject.key]: value,
                        }));
                      }}
                      placeholder="0 - 100"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
                    />
                  </div>
                ))}
              </div>
            </div>
          </fieldset>

          {formError && (
            <p role="alert" className="text-sm text-red-600">
              {formError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving || isLoading}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300 disabled:cursor-wait disabled:opacity-60"
            >
              {isSaving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan perubahan"
                  : "Simpan nilai"}
            </button>
          </div>
        </form>
      </dialog>
    </AdminShell>
  );
}
