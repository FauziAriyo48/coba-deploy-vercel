import type { GeocodeResult } from "@/types/route";

const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";
const NOMINATIM_HEADERS = {
  "User-Agent": "DataKitaRoutePlanner/1.0 (https://vercel.com)",
  Accept: "application/json",
};

type NominatimSearchItem = {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
};

type NominatimReverseResponse = {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  error?: string;
};

function parseCoordinate(value: string | null, min: number, max: number) {
  if (!value) return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < min || numeric > max) {
    return null;
  }
  return numeric;
}

function buildShortLabel(name: string | undefined, displayName: string): string {
  const trimmedName = name?.trim();
  if (trimmedName) return trimmedName;
  const firstSegment = displayName.split(",")[0]?.trim();
  return firstSegment || displayName;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const lat = parseCoordinate(searchParams.get("lat"), -90, 90);
  const lng = parseCoordinate(searchParams.get("lng"), -180, 180);

  if (lat !== null && lng !== null) {
    try {
      const url = new URL(`${NOMINATIM_BASE_URL}/reverse`);
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lng));
      url.searchParams.set("accept-language", "id");

      const response = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        return Response.json(
          { error: "Gagal mengambil nama lokasi dari peta." },
          { status: 502 },
        );
      }

      const data = (await response.json()) as NominatimReverseResponse;
      const displayName =
        data.display_name?.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      const result: GeocodeResult = {
        lat,
        lng,
        label: buildShortLabel(data.name, displayName),
        displayName,
      };
      return Response.json(result);
    } catch {
      return Response.json(
        {
          lat,
          lng,
          label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          displayName: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        } satisfies GeocodeResult,
      );
    }
  }

  if (!query || query.length < 2 || query.length > 150) {
    return Response.json(
      { error: "Masukkan kata kunci lokasi minimal 2 karakter." },
      { status: 400 },
    );
  }

  try {
    const url = new URL(`${NOMINATIM_BASE_URL}/search`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "6");
    url.searchParams.set("accept-language", "id");

    const response = await fetch(url.toString(), {
      headers: NOMINATIM_HEADERS,
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return Response.json(
        { error: "Layanan pencarian lokasi sedang sibuk. Coba lagi sebentar." },
        { status: 502 },
      );
    }

    const items = (await response.json()) as NominatimSearchItem[];
    const results: GeocodeResult[] = [];

    for (const item of items) {
      const itemLat = Number(item.lat);
      const itemLng = Number(item.lon);
      if (!Number.isFinite(itemLat) || !Number.isFinite(itemLng)) continue;

      const displayName =
        item.display_name?.trim() || `${itemLat.toFixed(5)}, ${itemLng.toFixed(5)}`;
      results.push({
        lat: itemLat,
        lng: itemLng,
        label: buildShortLabel(item.name, displayName),
        displayName,
      });
    }

    return Response.json(results);
  } catch (error) {
    console.error("GET /api/rute/geocode failed", error);
    return Response.json(
      { error: "Gagal menghubungi layanan pencarian lokasi." },
      { status: 503 },
    );
  }
}
