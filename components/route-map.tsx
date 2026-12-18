"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import type { GeoPoint, RouteOption } from "@/types/route";

type RouteMapProps = {
  origin: GeoPoint | null;
  destination: GeoPoint | null;
  routes: RouteOption[];
  selectedRouteId: string | null;
  onMapClick: (lat: number, lng: number) => void;
  onSelectRoute: (routeId: string) => void;
};

const DEFAULT_CENTER: [number, number] = [-6.2, 106.816666];
const DEFAULT_ZOOM = 12;

function createPinIcon(label: string, colorClass: string) {
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.35);font-size:13px;font-weight:700;color:#ffffff;" class="${colorClass}">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  });
}

const originIcon = createPinIcon("1", "bg-emerald-600");
const destinationIcon = createPinIcon("2", "bg-rose-600");

export function RouteMap({
  origin,
  destination,
  routes,
  selectedRouteId,
  onMapClick,
  onSelectRoute,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routesLayerRef = useRef<L.LayerGroup | null>(null);

  const onMapClickRef = useRef(onMapClick);
  const onSelectRouteRef = useRef(onSelectRoute);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onSelectRouteRef.current = onSelectRoute;
  }, [onSelectRoute]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const routesLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      onMapClickRef.current(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;
    routesLayerRef.current = routesLayer;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      routesLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    const routesLayer = routesLayerRef.current;
    if (!map || !markersLayer || !routesLayer) return;

    markersLayer.clearLayers();
    routesLayer.clearLayers();

    const boundsPoints: [number, number][] = [];

    // Render unselected routes first so the active route always sits on top.
    for (const route of routes) {
      if (route.id === selectedRouteId || route.coordinates.length === 0) {
        continue;
      }

      const polyline = L.polyline(route.coordinates, {
        color: "#64748b",
        weight: 5,
        opacity: 0.55,
      }).addTo(routesLayer);

      polyline.on("click", (event) => {
        L.DomEvent.stopPropagation(event);
        onSelectRouteRef.current(route.id);
      });
    }

    const activeRoute = routes.find((route) => route.id === selectedRouteId);
    if (activeRoute && activeRoute.coordinates.length > 0) {
      L.polyline(activeRoute.coordinates, {
        color: "#2563eb",
        weight: 7,
        opacity: 0.92,
      }).addTo(routesLayer);

      for (const coord of activeRoute.coordinates) {
        boundsPoints.push(coord);
      }
    }

    if (origin) {
      const marker = L.marker([origin.lat, origin.lng], { icon: originIcon })
        .bindPopup(
          `<strong>Titik 1 (Asal)</strong><br/>${origin.label.replace(/</g, "&lt;")}`,
        )
        .addTo(markersLayer);
      marker.on("click", (event) => L.DomEvent.stopPropagation(event));
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination) {
      const marker = L.marker([destination.lat, destination.lng], {
        icon: destinationIcon,
      })
        .bindPopup(
          `<strong>Titik 2 (Tujuan)</strong><br/>${destination.label.replace(/</g, "&lt;")}`,
        )
        .addTo(markersLayer);
      marker.on("click", (event) => L.DomEvent.stopPropagation(event));
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [48, 48],
        maxZoom: 15,
      });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], Math.max(map.getZoom(), 14));
    }
  }, [origin, destination, routes, selectedRouteId]);

  return (
    <div
      ref={containerRef}
      aria-label="Peta interaktif rute dan jarak"
      className="h-[420px] w-full rounded-xl border border-slate-200 bg-slate-100 lg:h-[calc(100vh-11rem)] lg:min-h-[540px]"
    />
  );
}
