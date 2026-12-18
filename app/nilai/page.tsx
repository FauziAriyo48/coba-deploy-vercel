"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
            <Button type="button" onClick={() => openForm()}>
              <span aria-hidden="true">＋</span>
              Tambah nilai
            </Button>
          </div>
        </section>

        {pageMessage && (
          <Alert variant={databaseStatus === "error" ? "destructive" : "default"}>
            <AlertDescription>{pageMessage}</AlertDescription>
          </Alert>
        )}

        <section
          aria-label="Ringkasan nilai"
          className="grid gap-4 sm:grid-cols-3"
        >
          <Card><CardContent className="pt-5">
            <p className="text-sm text-muted-foreground">Total siswa</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{grades.length}</p>
          </CardContent></Card>
          <Card><CardContent className="pt-5">
            <p className="text-sm text-muted-foreground">Rata-rata keseluruhan</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">
              {grades.length > 0 ? overallAverage.toFixed(1) : "—"}
            </p>
          </CardContent></Card>
          <Card><CardContent className="pt-5">
            <p className="text-sm text-muted-foreground">Status Firestore</p>
            <p className="mt-2 flex items-center gap-2 font-medium">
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
          </CardContent></Card>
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
                  <Progress value={percentage} />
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
              <Input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.currentTarget.value)}
                placeholder="Cari NIS atau nama siswa..."
              />
            </label>
          </div>

          <div className="overflow-x-auto">
            <Table className="min-w-[980px]">
              <TableHeader>
                <TableRow>
                  <TableHead>NIS</TableHead>
                  <TableHead>Nama Siswa</TableHead>
                  {GRADE_SUBJECTS.map((subject) => (
                    <TableHead key={subject.key} title={subject.label} className="text-center">
                      {subject.shortLabel}
                    </TableHead>
                  ))}
                  <TableHead className="text-center">Rata-rata</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={GRADE_SUBJECTS.length + 4} className="py-10 text-center text-muted-foreground">
                      Memuat daftar nilai...
                    </TableCell>
                  </TableRow>
                ) : filteredGrades.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={GRADE_SUBJECTS.length + 4} className="py-10 text-center text-muted-foreground">
                      {grades.length === 0
                        ? "Belum ada data nilai. Tambahkan nilai siswa menggunakan tombol Tambah nilai."
                        : "Data NIS atau nama siswa yang dicari tidak ditemukan."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredGrades.map((grade) => {
                    const average = calculateAverageScore(grade.scores);
                    return (
                      <TableRow key={grade.id}>
                        <TableCell className="font-mono text-xs font-semibold tabular-nums">
                          {grade.nis}
                        </TableCell>
                        <TableCell className="max-w-48 font-medium">
                          <span className="block truncate">
                            {grade.studentName}
                          </span>
                        </TableCell>
                        {GRADE_SUBJECTS.map((subject) => (
                          <TableCell key={subject.key} className="text-center tabular-nums">
                            {formatScore(grade.scores[subject.key])}
                          </TableCell>
                        ))}
                        <TableCell className="text-center">
                          <Badge variant="outline" className={getAverageTone(average)}>
                            {average.toFixed(1)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-3">
                            <Button type="button" variant="link" onClick={() => openForm(grade)}>
                              Ubah
                            </Button>
                            <Button type="button" variant="destructive" size="sm" onClick={() => handleDelete(grade)}>
                              Hapus
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) clearForm();
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Ubah nilai siswa" : "Tambah nilai siswa"}
            </DialogTitle>
            <DialogDescription>
              Isi NIS, nama siswa, dan nilai 0–100 untuk 7 mata pelajaran.
            </DialogDescription>
          </DialogHeader>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <fieldset
            disabled={isLoading || isSaving}
            className="space-y-5 disabled:opacity-70"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nis">
                  NIS <span className="text-destructive">*</span>
                </Label>
                <Input
                  ref={nisInputRef}
                  id="nis"
                  value={nis}
                  onChange={(event) => setNis(event.currentTarget.value)}
                  maxLength={30}
                  required
                  placeholder="Contoh: 2026001"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="studentName">
                  Nama Siswa <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="studentName"
                  value={studentName}
                  onChange={(event) =>
                    setStudentName(event.currentTarget.value)
                  }
                  maxLength={100}
                  required
                  placeholder="Masukkan nama lengkap siswa"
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
                  <div key={subject.key} className="space-y-1.5">
                    <Label htmlFor={`score-${subject.key}`}>
                      {subject.label} <span className="text-destructive">*</span>
                    </Label>
                    <Input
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
                    />
                  </div>
                ))}
              </div>
            </div>
          </fieldset>

          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsFormOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isSaving || isLoading}
            >
              {isSaving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan perubahan"
                  : "Simpan nilai"}
            </Button>
          </div>
        </form>
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
