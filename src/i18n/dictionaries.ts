import type { Locale } from "./locales";

const es = {
  tagline: "Mira. Publica. Confirma.",
  description: "Reportes comunitarios e información de seguridad para Cuba.",
  nav: { label: "Principal", feed: "Inicio", map: "Mapa" },
  switchLanguage: "English",
  feed: { title: "Reportes recientes", empty: "Todavía no hay reportes." },
  map: { title: "Mapa", empty: "El mapa todavía no está disponible." },
  anonymity: "Ningún sitio web puede garantizar el anonimato.",
};

export type Dictionary = typeof es;

const en: Dictionary = {
  tagline: "See it. Post it. Confirm it.",
  description: "Community reporting and safety information for Cuba.",
  nav: { label: "Main", feed: "Home", map: "Map" },
  switchLanguage: "Español",
  feed: { title: "Recent reports", empty: "There are no reports yet." },
  map: { title: "Map", empty: "The map is not available yet." },
  anonymity: "No website can guarantee anonymity.",
};

export const dictionaries: Record<Locale, Dictionary> = { es, en };
