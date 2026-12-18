"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { getApiError, getErrorMessage, readJsonSafely } from "@/lib/api-client";
import {
  buildGoogleMapsTrafficUrl,
  calculateStraightDistanceMeters,
  formatDistance,
  formatDuration,
} from "@/lib/route-utils";
import type { GeocodeResult, GeoPoint, RouteOption } from "@/types/route";

const RouteMap = dynamic(
  () => import("@/components/route-map").then((mod) => mod.RouteMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500 lg:h-[calc(100vh-11rem)] lg:min-h-[540px]">
        Memuat peta OpenStreetMap...
      </div>
    ),
  },
);

type PinTarget = "origin" | "destination";

const SAMPLE_ORIGIN: GeoPoint = {
  lat: -6.175392,
  lng: 106.827153,
  label: "Monumen Nasional (Monas), Jakarta Pusat",
};

const SAMPLE_DESTINATION: GeoPoint = {
  lat: -6.125556,
  lng: 106.655833,
  label: "Bandara Internasional Soekarno-Hatta, Tangerang",
};

function isGeocodeResult(value: unknown): value is GeocodeResult {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.lat === "number" &&
    typeof item.lng === "number" &&
    typeof item.label === "string" &&
    typeof item.displayName === "string"
  );
}

function isRouteOption(value: unknown): value is RouteOption {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.label === "string" &&
    typeof item.summary === "string" &&
    typeof item.distanceMeters === "number" &&
    typeof item.durationSeconds === "number" &&
    Array.isArray(item.coordinates) &&
    Array.isArray(item.steps)
  );
}

export default function RoutePlannerPage() {
  const [origin, setOrigin] = useState<GeoPoint | null>(null);
  const [destination, setDestination] = useState<GeoPoint | null>(null);
  const [activePinTarget, setActivePinTarget] = useState<PinTarget>("origin");

  const [originQuery, setOriginQuery] = useState("");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [originResults, setOriginResults] = useState<GeocodeResult[]>([]);
  const [destinationResults, setDestinationResults] = useState<GeocodeResult[]>(
    [],
  );
  const [searchingTarget, setSearchingTarget] = useState<PinTarget | null>(
    null,
  );
  const [isLocating, setIsLocating] = useState(false);

  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [isRouting, setIsRouting] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!origin || !destination) return;

    const controller = new AbortController();
    const originPoint = origin;
    const destPoint = destination;

    async function loadRoutes() {
      setIsRouting(true);
      setErrorMessage("");
      try {
        const params = new URLSearchParams({
          originLat: String(originPoint.lat),
          originLng: String(originPoint.lng),
          destLat: String(destPoint.lat),
          destLng: String(destPoint.lng),
        });
        const response = await fetch(`/api/rute/directions?${params}`, {
          signal: controller.signal,
        });
        const result = await readJsonSafely(response);

        if (!response.ok) {
          throw new Error(getApiError(result, "Gagal menghitung rute."));
        }
        if (!Array.isArray(result) || !result.every(isRouteOption)) {
          throw new Error("Respons rute dari server tidak valid.");
        }

        setRoutes(result);
        setSelectedRouteId(result[0]?.id ?? null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setRoutes([]);
        setSelectedRouteId(null);
        setErrorMessage(
          getErrorMessage(error, "Gagal menghitung estimasi rute."),
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsRouting(false);
        }
      }
    }

    void loadRoutes();
    return () => controller.abort();
  }, [origin, destination]);

  async function handleSearchLocation(
    target: PinTarget,
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const query = (target === "origin" ? originQuery : destinationQuery).trim();
    if (query.length < 2) {
      setErrorMessage("Masukkan minimal 2 karakter untuk mencari lokasi.");
      return;
    }

    setErrorMessage("");
    setSearchingTarget(target);
    try {
      const params = new URLSearchParams({ q: query });
      const response = await fetch(`/api/rute/geocode?${params}`);
      const result = await readJsonSafely(response);
      if (!response.ok) {
        throw new Error(getApiError(result, "Pencarian lokasi gagal."));
      }
      if (!Array.isArray(result) || !result.every(isGeocodeResult)) {
        throw new Error("Hasil pencarian lokasi tidak valid.");
      }
      if (result.length === 0) {
        setErrorMessage(`Lokasi "${query}" tidak ditemukan.`);
      }

      if (target === "origin") {
        setOriginResults(result);
      } else {
        setDestinationResults(result);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Gagal mencari lokasi."));
    } finally {
      setSearchingTarget(null);
    }
  }

  function applySearchResult(target: PinTarget, result: GeocodeResult) {
    const point: GeoPoint = {
      lat: result.lat,
      lng: result.lng,
      label: result.displayName,
    };

    if (target === "origin") {
      setOrigin(point);
      setOriginQuery(result.label);
      setOriginResults([]);
      if (!destination) setActivePinTarget("destination");
    } else {
      setDestination(point);
      setDestinationQuery(result.label);
      setDestinationResults([]);
    }
  }

  async function reverseLocatePoint(
    target: PinTarget,
    lat: number,
    lng: number,
  ) {
    const fallbackLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const initialPoint: GeoPoint = { lat, lng, label: fallbackLabel };

    if (target === "origin") {
      setOrigin(initialPoint);
      setOriginQuery(fallbackLabel);
      setOriginResults([]);
      if (!destination) setActivePinTarget("destination");
    } else {
      setDestination(initialPoint);
      setDestinationQuery(fallbackLabel);
      setDestinationResults([]);
    }

    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
      });
      const response = await fetch(`/api/rute/geocode?${params}`);
      const result = await readJsonSafely(response);
      if (!response.ok || !isGeocodeResult(result)) return;

      if (target === "origin") {
        setOrigin((current) =>
          current && current.lat === lat && current.lng === lng
            ? { lat, lng, label: result.displayName }
            : current,
        );
        setOriginQuery(result.label);
      } else {
        setDestination((current) =>
          current && current.lat === lat && current.lng === lng
            ? { lat, lng, label: result.displayName }
            : current,
        );
        setDestinationQuery(result.label);
      }
    } catch {
      // Keep coordinate label fallback when reverse geocoding fails.
    }
  }

  function handleMapClick(lat: number, lng: number) {
    setErrorMessage("");
    void reverseLocatePoint(activePinTarget, lat, lng);
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setErrorMessage("Browser Anda tidak mendukung fitur lokasi GPS.");
      return;
    }

    setErrorMessage("");
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        void reverseLocatePoint(
          "origin",
          position.coords.latitude,
          position.coords.longitude,
        );
      },
      () => {
        setIsLocating(false);
        setErrorMessage(
          "Gagal mengakses lokasi Anda. Pastikan izin lokasi di browser aktif.",
        );
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function handleSwapPoints() {
    const nextOrigin = destination;
    const nextDestination = origin;
    setOrigin(nextOrigin);
    setDestination(nextDestination);
    setOriginQuery(nextOrigin?.label ?? "");
    setDestinationQuery(nextDestination?.label ?? "");
    setOriginResults([]);
    setDestinationResults([]);
  }

  function handleReset() {
    setOrigin(null);
    setDestination(null);
    setOriginQuery("");
    setDestinationQuery("");
    setOriginResults([]);
    setDestinationResults([]);
    setRoutes([]);
    setSelectedRouteId(null);
    setShowSteps(false);
    setErrorMessage("");
    setActivePinTarget("origin");
  }

  function handleLoadSample() {
    setErrorMessage("");
    setOrigin(SAMPLE_ORIGIN);
    setDestination(SAMPLE_DESTINATION);
    setOriginQuery(SAMPLE_ORIGIN.label);
    setDestinationQuery(SAMPLE_DESTINATION.label);
    setOriginResults([]);
    setDestinationResults([]);
  }

  const activeRoutes = origin && destination ? routes : [];
  const selectedRoute =
    activeRoutes.find((route) => route.id === selectedRouteId) ??
    activeRoutes[0] ??
    null;
  const straightDistance =
    origin && destination
      ? calculateStraightDistanceMeters(origin, destination)
      : null;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              PR
            </span>
            <div>
              <h1 className="text-base font-semibold text-slate-900 sm:text-lg">
                Peta &amp; Estimasi Rute
              </h1>
              <p className="text-xs text-slate-500">
                Ukur jarak, bandingkan rute alternatif, dan tentukan pin lokasi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Contoh rute
            </button>
            <Link
              href="/"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              Panel Admin
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 sm:text-sm">
          <p>
            <strong>Mode Gratis (OpenStreetMap &amp; OSRM):</strong>{" "}
            menampilkan estimasi jarak dan pilihan rute dalam kondisi lalu
            lintas normal (data kemacetan real-time tidak tersedia tanpa API key
            berbayar).
          </p>
          {origin && destination && (
            <a
              href={buildGoogleMapsTrafficUrl(origin, destination)}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-amber-950"
            >
              Cek macet di Google Maps ↗
            </a>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[400px_1fr]">
          <section
            aria-label="Pengaturan lokasi dan rute"
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Mode Klik di Peta
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActivePinTarget("origin")}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    activePinTarget === "origin"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  ● Pilih Titik 1 (Asal)
                </button>
                <button
                  type="button"
                  onClick={() => setActivePinTarget("destination")}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    activePinTarget === "destination"
                      ? "border-rose-600 bg-rose-50 text-rose-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  ● Pilih Titik 2 (Tujuan)
                </button>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="origin-search"
                    className="text-xs font-semibold text-emerald-700"
                  >
                    1. Tempat Asal
                  </label>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={isLocating}
                    className="text-xs font-medium text-blue-700 hover:text-blue-900 disabled:opacity-60"
                  >
                    {isLocating ? "Mencari GPS..." : "Pakai lokasi saya"}
                  </button>
                </div>
                <form
                  onSubmit={(event) => handleSearchLocation("origin", event)}
                  className="flex gap-2"
                >
                  <input
                    id="origin-search"
                    type="search"
                    value={originQuery}
                    onChange={(event) =>
                      setOriginQuery(event.currentTarget.value)
                    }
                    placeholder="Cari alamat atau tempat asal..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
                  />
                  <button
                    type="submit"
                    disabled={searchingTarget === "origin"}
                    className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-900 disabled:opacity-60"
                  >
                    {searchingTarget === "origin" ? "..." : "Cari"}
                  </button>
                </form>
                {origin && (
                  <p className="mt-1 truncate text-xs text-slate-500">
                    Pin: {origin.label}
                  </p>
                )}
                {originResults.length > 0 && (
                  <ul className="mt-2 max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 text-xs">
                    {originResults.map((item, index) => (
                      <li key={`${item.lat}-${item.lng}-${index}`}>
                        <button
                          type="button"
                          onClick={() => applySearchResult("origin", item)}
                          className="w-full px-3 py-2 text-left transition hover:bg-blue-50"
                        >
                          <span className="block font-medium text-slate-900">
                            {item.label}
                          </span>
                          <span className="block truncate text-slate-500">
                            {item.displayName}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label
                  htmlFor="destination-search"
                  className="mb-1 block text-xs font-semibold text-rose-700"
                >
                  2. Tempat Tujuan
                </label>
                <form
                  onSubmit={(event) =>
                    handleSearchLocation("destination", event)
                  }
                  className="flex gap-2"
                >
                  <input
                    id="destination-search"
                    type="search"
                    value={destinationQuery}
                    onChange={(event) =>
                      setDestinationQuery(event.currentTarget.value)
                    }
                    placeholder="Cari alamat atau tempat tujuan..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-100"
                  />
                  <button
                    type="submit"
                    disabled={searchingTarget === "destination"}
                    className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-900 disabled:opacity-60"
                  >
                    {searchingTarget === "destination" ? "..." : "Cari"}
                  </button>
                </form>
                {destination && (
                  <p className="mt-1 truncate text-xs text-slate-500">
                    Pin: {destination.label}
                  </p>
                )}
                {destinationResults.length > 0 && (
                  <ul className="mt-2 max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 text-xs">
                    {destinationResults.map((item, index) => (
                      <li key={`${item.lat}-${item.lng}-${index}`}>
                        <button
                          type="button"
                          onClick={() =>
                            applySearchResult("destination", item)
                          }
                          className="w-full px-3 py-2 text-left transition hover:bg-blue-50"
                        >
                          <span className="block font-medium text-slate-900">
                            {item.label}
                          </span>
                          <span className="block truncate text-slate-500">
                            {item.displayName}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSwapPoints}
                  disabled={!origin && !destination}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  ⇅ Tukar Asal &amp; Tujuan
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={!origin && !destination && !errorMessage}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Reset
                </button>
              </div>
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {errorMessage}
              </p>
            )}

            <div className="border-t border-slate-100 pt-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Estimasi &amp; Pilihan Rute
              </h2>

              {isRouting ? (
                <p className="mt-3 text-sm text-slate-500">
                  Menghitung jarak dan rute alternatif...
                </p>
              ) : activeRoutes.length === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  Pilih <strong>Titik 1</strong> dan <strong>Titik 2</strong>{" "}
                  dengan cara mencari alamat di atas atau langsung klik pada
                  peta.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {selectedRoute && (
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center">
                      <div>
                        <p className="text-[11px] text-slate-500">Jarak Rute</p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
                          {formatDistance(selectedRoute.distanceMeters)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          Estimasi Normal
                        </p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-blue-700">
                          {formatDuration(selectedRoute.durationSeconds)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          Garis Lurus
                        </p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-700">
                          {straightDistance !== null
                            ? formatDistance(straightDistance)
                            : "—"}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {activeRoutes.map((route) => {
                      const isSelected = route.id === selectedRoute?.id;
                      return (
                        <button
                          key={route.id}
                          type="button"
                          onClick={() => setSelectedRouteId(route.id)}
                          className={`w-full rounded-lg border p-3 text-left transition ${
                            isSelected
                              ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {route.label}
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-blue-700">
                              {formatDuration(route.durationSeconds)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="truncate">{route.summary}</span>
                            <span className="shrink-0 tabular-nums font-medium">
                              {formatDistance(route.distanceMeters)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedRoute && selectedRoute.steps.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowSteps((prev) => !prev)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-900"
                      >
                        {showSteps
                          ? "Sembunyikan langkah arah"
                          : `Lihat panduan arah (${selectedRoute.steps.length} langkah)`}
                      </button>
                      {showSteps && (
                        <ol className="mt-2 max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                          {selectedRoute.steps.map((step, index) => (
                            <li
                              key={`${index}-${step.instruction}`}
                              className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-1.5 last:border-b-0 last:pb-0"
                            >
                              <span className="text-slate-700">
                                {index + 1}. {step.instruction}
                              </span>
                              <span className="shrink-0 tabular-nums text-slate-500">
                                {formatDistance(step.distanceMeters)}
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section aria-label="Tampilan peta rute" className="min-w-0">
            <RouteMap
              origin={origin}
              destination={destination}
              routes={activeRoutes}
              selectedRouteId={selectedRoute?.id ?? null}
              onMapClick={handleMapClick}
              onSelectRoute={setSelectedRouteId}
            />
          </section>
        </div>
      </main>
    </div>
  );
}
