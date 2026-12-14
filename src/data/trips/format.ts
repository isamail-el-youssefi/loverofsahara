/** Small pure helpers shared by the app and the build-time prerender (no Vite-only APIs in this file). */
import type { TripMeta } from "./schema";

const CITY_LABELS: Record<string, string> = {
  marrakech: "Marrakech",
  fez: "Fez",
  agadir: "Agadir",
  zagora: "Zagora",
  ouarzazate: "Ouarzazate",
  "mhamid el ghizlane": "M'Hamid El Ghizlane",
};

/** Departure cities in display order (keys of CITY_LABELS). */
export const DEPARTURE_CITIES = Object.keys(CITY_LABELS);

export const cityLabel = (city: string) => CITY_LABELS[city] ?? city;

/** Total per person for one price row in EUR: the rate x days, or x nights (days - 1) for per-night trips. */
export const tierTotal = (meta: Pick<TripMeta, "rateUnit">, tier: TripMeta["pricing"][number]) =>
  tier.pricePerPersonPerDay * (meta.rateUnit === "night" ? tier.days - 1 : tier.days);

/** Cheapest total per person for the whole trip in EUR (best group-size total). */
export const fromPrice = (meta: Pick<TripMeta, "pricing" | "rateUnit">) =>
  Math.min(...meta.pricing.map((p) => tierTotal(meta, p)));
