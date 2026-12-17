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
import type { Entry } from "@/types/entry";

const LEGACY_STORAGE_KEY = "pendataan-umum-v1";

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

function normalizeLegacyEntries(value: unknown): Entry[] | null {
  if (!Array.isArray(value)) return null;

  const entries: Entry[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return null;
    }

    const record = item as Record<string, unknown>;
    const email = typeof record.email === "string" ? record.email : record.contact;
    if (
      typeof record.id !== "string" ||
      typeof record.name !== "string" ||
      typeof email !== "string" ||
      typeof record.notes !== "string"
    ) {
      return null;
    }

    entries.push({
      id: record.id,
      name: record.name,
      email,
      notes: record.notes,
    });
  }

  return entries;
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
  payload: Omit<Entry, "id"> & { id?: string },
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

async function loadEntries(onUnauthorized?: () => void): Promise<{
  entries: Entry[];
  message: string;
}> {
  let entries = await fetchEntries(onUnauthorized);
  let legacyStorage: string | null;

  try {
    legacyStorage = window.localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return {
      entries,
      message:
        "Data Firestore berhasil dimuat, tetapi data lama browser tidak dapat diperiksa.",
    };
  }

  if (legacyStorage === null) {
    return { entries, message: "" };
  }

  let legacyEntries: unknown;
  try {
    legacyEntries = JSON.parse(legacyStorage);
  } catch {
    return {
      entries,
      message:
        "Data lama di browser tidak dapat dibaca. Data tersebut belum dihapus.",
    };
  }

  const normalizedLegacyEntries = normalizeLegacyEntries(legacyEntries);
  if (!normalizedLegacyEntries) {
    return {
      entries,
      message:
        "Format data lama di browser tidak valid. Data tersebut belum dihapus.",
    };
  }

  for (const entry of [...normalizedLegacyEntries].reverse()) {
    try {
      const importedEntry = await saveEntry(
        entry,
        undefined,
        onUnauthorized,
      );
      entries = [
        importedEntry,
        ...entries.filter((current) => current.id !== importedEntry.id),
      ];
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      return {
        entries,
        message: `Pemindahan data browser belum selesai: ${getErrorMessage(error, "terjadi kesalahan")}. Data lama tetap tersimpan di browser.`,
      };
    }
  }

  entries = await fetchEntries(onUnauthorized);
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    return {
      entries,
      message:
        "Data sudah tersimpan di Firestore, tetapi salinan lama di browser tidak dapat dihapus.",
    };
  }

  return {
    entries,
    message:
      normalizedLegacyEntries.length > 0
        ? `${normalizedLegacyEntries.length} data lama berhasil dipindahkan ke Firestore.`
        : "",
  };
}

export default function Home() {
  const router = useRouter();
  const entryFormDialogRef = useRef<HTMLDialogElement>(null);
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
        const result = await loadEntries(() => router.replace("/login"));
        if (!active) return;
        setEntries(result.entries);
        setPageMessage(result.message);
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
    const dialog = entryFormDialogRef.current;
    if (!dialog) return;

    if (isEntryFormOpen && !dialog.open) {
      dialog.showModal();
      nameInputRef.current?.focus();
    } else if (!isEntryFormOpen && dialog.open) {
      dialog.close();
    }
  }, [isEntryFormOpen]);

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
                <button
                  type="button"
                  onClick={() => openEntryForm()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
                >
                  <span aria-hidden="true">＋</span>
                  Tambah data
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
              aria-label="Ringkasan jumlah data"
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">Total data</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">
                  {entries.length}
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
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(event) =>
                        setSearchTerm(event.currentTarget.value)
                      }
                      placeholder="Cari nama, email, catatan..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
                    />
                  </label>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-160 border-collapse text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-medium">Nama</th>
                        <th className="px-5 py-3 font-medium">Email</th>
                        <th className="px-5 py-3 font-medium">Catatan</th>
                        <th className="px-5 py-3 text-right font-medium">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {isLoading ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-5 py-10 text-center text-slate-500"
                          >
                            Memuat data...
                          </td>
                        </tr>
                      ) : filteredEntries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-5 py-10 text-center text-slate-500"
                          >
                            {entries.length === 0
                              ? "Belum ada data. Tambahkan data menggunakan formulir."
                              : "Data yang dicari tidak ditemukan."}
                          </td>
                        </tr>
                      ) : (
                        filteredEntries.map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="max-w-48 px-5 py-4 font-medium text-slate-900">
                              <span className="block truncate">{entry.name}</span>
                            </td>
                            <td className="max-w-56 px-5 py-4 text-slate-600">
                              <span className="block truncate">
                                {entry.email}
                              </span>
                            </td>
                            <td className="max-w-64 px-5 py-4 text-slate-500">
                              <span className="block truncate">
                                {entry.notes || "—"}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleEdit(entry)}
                                  className="font-medium text-blue-700 hover:text-blue-900"
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(entry)}
                                  className="font-medium text-red-600 hover:text-red-800"
                                >
                                  Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>

      <dialog
        ref={entryFormDialogRef}
        aria-labelledby="entry-form-title"
        aria-describedby="entry-form-description"
        onClose={() => {
          setIsEntryFormOpen(false);
          clearForm();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setIsEntryFormOpen(false);
          }
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div>
            <h2
              id="entry-form-title"
              className="text-lg font-semibold text-slate-900"
            >
              {editingId ? "Ubah data" : "Tambah data"}
            </h2>
            <p
              id="entry-form-description"
              className="mt-1 text-sm text-slate-500"
            >
              Lengkapi informasi nama dan email. Kolom bertanda * wajib diisi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsEntryFormOpen(false)}
            aria-label="Tutup formulir"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
          >
            ×
          </button>
        </div>

        <form className="space-y-4 p-6" onSubmit={handleSubmit}>
          <fieldset
            disabled={isLoading || isSaving}
            className="space-y-4 disabled:opacity-70"
          >
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700"
                htmlFor="name"
              >
                Nama <span className="text-red-600">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="name"
                autoComplete="name"
                autoFocus
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                maxLength={100}
                required
                placeholder="Masukkan nama"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700"
                htmlFor="email"
              >
                Email <span className="text-red-600">*</span>
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                maxLength={120}
                required
                placeholder="Masukkan email"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700"
                htmlFor="notes"
              >
                Catatan
              </label>
              <textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.currentTarget.value)}
                maxLength={500}
                rows={4}
                placeholder="Catatan tambahan (opsional)"
                className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
              />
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
              onClick={() => setIsEntryFormOpen(false)}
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
                  : "Simpan data"}
            </button>
          </div>
        </form>
      </dialog>
    </AdminShell>
  );
}