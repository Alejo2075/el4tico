// Mirrors the check constraints and review rules in migrations/.
export const categoryGroups = {
  community: ["general"],
  services: ["electricity", "water", "internet", "transport", "supplies", "health"],
  crisis: ["strike_damage", "urgent_help", "shelter"],
  rights: ["protest", "detention", "abuse", "harassment"],
} as const;

export type CategoryGroup = keyof typeof categoryGroups;
export type Category = (typeof categoryGroups)[CategoryGroup][number];

export function hidesLocation(category: Category) {
  return (categoryGroups.rights as readonly string[]).includes(category);
}

export function needsReview(category: Category) {
  return hidesLocation(category) || category === "strike_damage";
}

export const provinces = {
  pri: "Pinar del Río", art: "Artemisa", hab: "La Habana", may: "Mayabeque",
  mtz: "Matanzas", cfg: "Cienfuegos", vcl: "Villa Clara", ssp: "Sancti Spíritus",
  cav: "Ciego de Ávila", cmg: "Camagüey", ltu: "Las Tunas", hol: "Holguín",
  gra: "Granma", scu: "Santiago de Cuba", gtm: "Guantánamo", ijv: "Isla de la Juventud",
} as const;

export type Province = keyof typeof provinces;

/** Rounds to the same grid of about 2 km as the database, so exact positions never leave the device. */
export function roundCoordinate(value: number) {
  return Number((Math.round(value / 0.02) * 0.02).toFixed(2));
}

export function insideCuba(lat: number, lng: number) {
  return lat >= 19 && lat <= 24 && lng >= -86 && lng <= -73;
}

/** Categories that can be reported with one tap, without text. */
export const quickCategories = categoryGroups.services;

export type Trust = "unverified" | "confirming" | "high" | "disputed" | "stale";

export type Report = {
  id: number;
  category: Category;
  body: string | null;
  condition: "out" | "back" | null;
  province: Province;
  lat: number | null;
  lng: number | null;
  created_at: string;
  signature: string | null;
  confirmations: number;
  disputes: number;
  likes: number;
  replies: number;
  trust: Trust;
  photo: string | null;
};

export const reportColumns =
  "id, category, body, condition, province, lat, lng, created_at, signature, confirmations, disputes, likes, replies, trust, photo";
