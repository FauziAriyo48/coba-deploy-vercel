"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import type { Entry } from "@/types/entry";

function isEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;

  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    typeof entry.name === "string" &&
    typeof entry.email === "string" &&
    typeof entry.notes === "string"
  );
}

async function fetchEntries(onUnauthorized?: () => void): Promise<Entry[]> {
  const response = await fetch("/api/entries", { cache: "no-store" });
  handleUnauthorized(response, onUnauthorized);
  const result = await readJsonSafely(response);

  if (!response.ok) {
    throw new Error(getApiError(result, "Gagal memuat data."));
  }
  if (!Array.isArray(result) || !result.every(isEntry)) {
    throw new Error("Respons daftar data dari server tidak valid.");
  }
  return result;
}

async function saveEntry(
  payload: Omit<Entry, "id">,
  id?: string,
  onUnauthorized?: () => void,
): Promise<Entry> {
  const response = await fetch(
    id ? `/api/entries/${encodeURIComponent(id)}` : "/api/entries",
    {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  handleUnauthorized(response, onUnauthorized);
  const result = await readJsonSafely(response);

  if (!response.ok) {
    throw new Error(getApiError(result, "Gagal menyimpan data."));
  }
  if (!isEntry(result)) {
    throw new Error("Respons data dari server tidak valid.");
  }

  return result;
}

async function deleteEntry(
  id: string,
  onUnauthorized?: () => void,
): Promise<void> {
  const response = await fetch(`/api/entries/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  handleUnauthorized(response, onUnauthorized);

  if (!response.ok) {
    const result = await readJsonSafely(response);
    throw new Error(getApiError(result, "Gagal menghapus data."));
  }
}

export default function Home() {
  const router = useRouter();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [databaseStatus, setDatabaseStatus] = useState<
    "loading" | "connected" | "error"
  >("loading");
  const [pageMessage, setPageMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isEntryFormOpen, setIsEntryFormOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const filteredEntries = entries.filter((entry) => {
    const search = searchTerm.trim().toLocaleLowerCase("id-ID");
    return (
      entry.name.toLocaleLowerCase("id-ID").includes(search) ||
      entry.email.toLocaleLowerCase("id-ID").includes(search) ||
      entry.notes.toLocaleLowerCase("id-ID").includes(search)
    );
  });
  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const result = await fetchEntries(() => router.replace("/login"));
        if (!active) return;
        setEntries(result);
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


  function clearForm() {
    setName("");
    setEmail("");
    setNotes("");
    setEditingId(null);
    setFormError("");
  }

  function openEntryForm(entry?: Entry) {
    clearForm();
    if (entry) {
      setName(entry.name);
      setEmail(entry.email);
      setNotes(entry.notes);
      setEditingId(entry.id);
    }
    setIsEntryFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) {
      setFormError("Nama dan email wajib diisi.");
      return;
    }

    setIsSaving(true);
    setFormError("");
    try {
      const savedEntry = await saveEntry(
        {
          name: trimmedName,
          email: trimmedEmail,
          notes: notes.trim(),
        },
        editingId ?? undefined,
        () => router.replace("/login"),
      );
      setEntries((currentEntries) =>
        editingId
          ? currentEntries.map((current) =>
              current.id === editingId ? savedEntry : current,
            )
          : [savedEntry, ...currentEntries],
      );
      setDatabaseStatus("connected");
      setPageMessage(
        editingId
          ? "Perubahan berhasil disimpan ke Firestore."
          : "Data berhasil disimpan ke Firestore.",
      );
      clearForm();
      setIsEntryFormOpen(false);
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      const message = getErrorMessage(error, "Data gagal disimpan.");
      setFormError(message);
      setPageMessage(message);
      setDatabaseStatus("error");
    } finally {
      setIsSaving(false);
    }
  }

  function handleEdit(entry: Entry) {
    openEntryForm(entry);
  }

  async function handleDelete(entry: Entry) {
    if (!window.confirm(`Hapus data ${entry.name}?`)) return;

    try {
      await deleteEntry(entry.id, () => router.replace("/login"));
      setEntries((currentEntries) =>
        currentEntries.filter((current) => current.id !== entry.id),
      );
      setDatabaseStatus("connected");
      setPageMessage("Data berhasil dihapus dari Firestore.");
      if (editingId === entry.id) clearForm();
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      const message = getErrorMessage(error, "Data gagal dihapus.");
      setPageMessage(message);
      setDatabaseStatus("error");
    }
  }

  return (
    <AdminShell
      breadcrumbLabel="Data"
      primaryActionLabel="Tambah data"
      onPrimaryAction={() => openEntryForm()}
    >
      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        <section id="overview">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm text-slate-500">Panel admin</p>
                  <h1 className="mt-1 text-2xl font-semibold text-slate-900">
                    Kelola data
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Cari, tambahkan, ubah, atau hapus data yang tersimpan.
                  </p>
                </div>
                <Button type="button" onClick={() => openEntryForm()}>
                  <span aria-hidden="true">＋</span>
                  Tambah data
                </Button>
              </div>
            </section>

            {pageMessage && (
              <Alert variant={databaseStatus === "error" ? "destructive" : "default"}>
                <AlertDescription>{pageMessage}</AlertDescription>
              </Alert>
            )}

            <section
              aria-label="Ringkasan jumlah data"
              className="grid gap-4 sm:grid-cols-2"
            >
              <Card>
                <CardContent className="pt-5">
                  <p className="text-sm text-muted-foreground">Total data</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">
                    {entries.length}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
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
                </CardContent>
              </Card>
            </section>

            <div>
              <section
                id="records"
                className="min-w-0 rounded-lg border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="font-semibold text-slate-900">
                      Daftar data
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {entries.length} catatan terdaftar
                    </p>
                  </div>
                  <label className="w-full sm:w-64">
                    <span className="sr-only">Cari data</span>
                    <Input
                      type="search"
                      value={searchTerm}
                      onChange={(event) =>
                        setSearchTerm(event.currentTarget.value)
                      }
                      placeholder="Cari nama, email, catatan..."
                    />
                  </label>
                </div>

                <div className="overflow-x-auto">
                  <Table className="min-w-160">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nama</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Catatan</TableHead>
                        <TableHead className="text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLoading ? (
                        <TableRow>
                          <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                            Memuat data...
                          </TableCell>
                        </TableRow>
                      ) : filteredEntries.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                            {entries.length === 0
                              ? "Belum ada data. Tambahkan data menggunakan formulir."
                              : "Data yang dicari tidak ditemukan."}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredEntries.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell className="max-w-48 font-medium">
                              <span className="block truncate">{entry.name}</span>
                            </TableCell>
                            <TableCell className="max-w-56">
                              <span className="block truncate">
                                {entry.email}
                              </span>
                            </TableCell>
                            <TableCell className="max-w-64 text-muted-foreground">
                              <span className="block truncate">
                                {entry.notes || "—"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-3">
                                <Button type="button" variant="link" onClick={() => handleEdit(entry)}>
                                  Ubah
                                </Button>
                                <Button type="button" variant="destructive" size="sm" onClick={() => handleDelete(entry)}>
                                  Hapus
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </section>
            </div>
          </div>

      <Dialog
        open={isEntryFormOpen}
        onOpenChange={(open) => {
          setIsEntryFormOpen(open);
          if (!open) {
            clearForm();
          }
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Ubah data" : "Tambah data"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi informasi nama dan email. Kolom bertanda * wajib diisi.
            </DialogDescription>
          </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <fieldset
            disabled={isLoading || isSaving}
            className="space-y-4 disabled:opacity-70"
          >
            <div className="space-y-1.5">
              <Label htmlFor="name">
                Nama <span className="text-destructive">*</span>
              </Label>
              <Input
                ref={nameInputRef}
                id="name"
                autoComplete="name"
                autoFocus
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                maxLength={100}
                required
                placeholder="Masukkan nama"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                maxLength={120}
                required
                placeholder="Masukkan email"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes">Catatan</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.currentTarget.value)}
                maxLength={500}
                rows={4}
                placeholder="Catatan tambahan (opsional)"
              />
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
              onClick={() => setIsEntryFormOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isSaving || isLoading}>
              {isSaving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan perubahan"
                  : "Simpan data"}
            </Button>
          </div>
        </form>
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}