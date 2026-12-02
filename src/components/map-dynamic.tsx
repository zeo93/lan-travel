"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "./ui";

/** Leaflet usa `window`: caricamento solo lato client. */
export const MapView = dynamic(() => import("./map-view"), { ssr: false, loading: () => <Skeleton className="h-full min-h-64 w-full !rounded-3xl" /> });
export type { MapMarker, MapRoute } from "./map-view";
