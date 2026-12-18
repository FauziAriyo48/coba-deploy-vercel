import type { RouteOption, RouteStep } from "@/types/route";

const OSRM_BASE_URL = "https://router.project-osrm.org";

type OsrmStep = {
  distance?: number;
  duration?: number;
  name?: string;
  maneuver?: {
    type?: string;
    modifier?: string;
  };
};

type OsrmLeg = {
  summary?: string;
  steps?: OsrmStep[];
};

type OsrmRoute = {
  distance?: number;
  duration?: number;
  geometry?: {
    coordinates?: [number, number][];
  };
  legs?: OsrmLeg[];
};

type OsrmResponse = {
  code?: string;
  message?: string;
  routes?: OsrmRoute[];
};

function parseCoordinate(value: string | null, min: number, max: number) {
  if (!value) return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < min || numeric > max) {
    return null;
  }
  return numeric;
}

const MODIFIER_LABELS: Record<string, string> = {
  left: "ke kiri",
  right: "ke kanan",
  "slight left": "serong kiri",
  "slight right": "serong kanan",
  "sharp left": "tajam ke kiri",
  "sharp right": "tajam ke kanan",
  uturn: "putar balik",
  straight: "lurus",
};

function formatStepInstruction(step: OsrmStep): string {
  const type = step.maneuver?.type ?? "";
  const modifier = step.maneuver?.modifier
    ? (MODIFIER_LABELS[step.maneuver.modifier] ?? step.maneuver.modifier)
    : "";
  const roadName = step.name?.trim();
  const roadSuffix = roadName ? ` ke ${roadName}` : "";

  if (type === "depart") {
    return roadName ? `Mulai perjalanan di ${roadName}` : "Mulai perjalanan";
  }
  if (type === "arrive") {
    return "Tiba di lokasi tujuan";
  }
  if (type === "roundabout" || type === "rotary") {
    return roadName
      ? `Masuk bundaran lalu keluar menuju ${roadName}`
      : "Masuk bundaran lalu keluar sesuai jalur";
  }
  if (type === "merge") {
    return `Gabung ke jalur${roadSuffix}`;
  }
  if (type === "fork") {
    return `Ambil cabang ${modifier || "jalur"}${roadSuffix}`;
  }
  if (type === "turn" || type === "end of road" || type === "on ramp" || type === "off ramp") {
    return `Belok ${modifier || "mengikuti jalan"}${roadSuffix}`.trim();
  }

  return roadName ? `Lanjutkan di ${roadName}` : "Lanjutkan perjalanan";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const originLat = parseCoordinate(searchParams.get("originLat"), -90, 90);
  const originLng = parseCoordinate(searchParams.get("originLng"), -180, 180);
  const destLat = parseCoordinate(searchParams.get("destLat"), -90, 90);
  const destLng = parseCoordinate(searchParams.get("destLng"), -180, 180);

  if (
    originLat === null ||
    originLng === null ||
    destLat === null ||
    destLng === null
  ) {
    return Response.json(
      { error: "Koordinat asal dan tujuan tidak valid." },
      { status: 400 },
    );
  }

  try {
    const url = new URL(
      `${OSRM_BASE_URL}/route/v1/driving/${originLng},${originLat};${destLng},${destLat}`,
    );
    url.searchParams.set("alternatives", "3");
    url.searchParams.set("overview", "full");
    url.searchParams.set("geometries", "geojson");
    url.searchParams.set("steps", "true");

    const response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });

    const data = (await response.json()) as OsrmResponse;
    if (!response.ok || data.code !== "Ok" || !Array.isArray(data.routes)) {
      return Response.json(
        {
          error:
            data.message ||
            "Rute jalan antara kedua lokasi tidak ditemukan.",
        },
        { status: 404 },
      );
    }

    const routes: RouteOption[] = data.routes.map((route, index) => {
      const coordinates: [number, number][] = (
        route.geometry?.coordinates ?? []
      ).map(([lng, lat]) => [lat, lng]);

      const steps: RouteStep[] = (route.legs ?? []).flatMap((leg) =>
        (leg.steps ?? []).map((step) => ({
          instruction: formatStepInstruction(step),
          distanceMeters: step.distance ?? 0,
          durationSeconds: step.duration ?? 0,
        })),
      );

      const summary =
        route.legs
          ?.map((leg) => leg.summary?.trim())
          .filter(Boolean)
          .join(" • ") || `Jalur alternatif ${index + 1}`;

      return {
        id: `route-${index + 1}`,
        label: index === 0 ? "Rute Utama (Tercepat)" : `Alternatif ${index}`,
        summary,
        distanceMeters: route.distance ?? 0,
        durationSeconds: route.duration ?? 0,
        coordinates,
        steps,
      };
    });

    return Response.json(routes);
  } catch (error) {
    console.error("GET /api/rute/directions failed", error);
    return Response.json(
      { error: "Gagal menghitung rute. Periksa koneksi dan coba lagi." },
      { status: 503 },
    );
  }
}
