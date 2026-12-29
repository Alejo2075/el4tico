import type { Province } from "@/reports/catalog";
import { project } from "./cuba";

/** Rough centre of each province, for reports without a location. */
const centres: Record<Province, [number, number]> = {
  pri: [22.4, -83.7], art: [22.8, -82.75], hab: [23.08, -82.35], may: [22.95, -81.9], mtz: [22.65, -81.2],
  cfg: [22.25, -80.55], vcl: [22.5, -79.9], ssp: [22.0, -79.4], cav: [21.9, -78.75], cmg: [21.45, -77.9],
  ltu: [21.0, -77.0], hol: [20.8, -76.0], gra: [20.3, -76.9], scu: [20.15, -75.95], gtm: [20.2, -74.95], ijv: [21.7, -82.8],
};

export function centre(province: Province) {
  return project(...centres[province]);
}
