"use client";

import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { ReportCard } from "@/components/report-card";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { field, kicker, quiet, secondary } from "@/lib/ui";
import { categoryGroups, provinces, type Category, type CategoryGroup, type Province, type Report } from "@/reports/catalog";

export type Point = { x: number; y: number };
type Props = {
  lang: Locale;
  dict: Dictionary;
  reports: (Report & { point: Point | null })[];
  centres: Record<Province, Point>;
  now: number;
  viewBox: string;
  children: ReactNode;
};
type Filters = { categories: Category[]; province: Province | ""; days: 0 | 1 | 7 };

const none: Filters = { categories: [], province: "", days: 7 };

// What a person is interested in stays on their device: it is never sent anywhere.
const key = "map-interests";
const listeners = new Set<() => void>();
let memory = "";

function read() {
  try {
    return localStorage.getItem(key) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function save(filters: Filters) {
  memory = JSON.stringify(filters);
  try {
    localStorage.setItem(key, memory);
  } catch {
    // Private browsing: the choice lasts while the page is open.
  }
  listeners.forEach((listener) => listener());
}

function parse(raw: string): Filters {
  try {
    const value = JSON.parse(raw);
    return {
      categories: Array.isArray(value.categories) ? value.categories : [],
      province: Object.hasOwn(provinces, value.province) ? value.province : "",
      days: [0, 1, 7].includes(value.days) ? value.days : 7,
    };
  } catch {
    return none;
  }
}

export function MapView({ lang, dict, reports, centres, now, viewBox, children }: Props) {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const filters = useMemo(() => parse(raw), [raw]);
  const { categories, province, days } = filters;
  const set = (next: Partial<Filters>) => save({ ...filters, ...next });
  const toggle = (values: readonly Category[], on: boolean) =>
    set({ categories: on ? [...new Set([...categories, ...values])] : categories.filter((c) => !values.includes(c)) });

  const matching = reports.filter(
    (r) =>
      (!days || Date.parse(r.created_at) >= now - days * 86_400_000) &&
      (!categories.length || categories.includes(r.category)),
  );
  const shown = province ? matching.filter((r) => r.province === province) : matching;
  const chip = (active: boolean) =>
    `${kicker} border-b-2 py-1 ${active ? "border-accent text-paper" : "border-transparent"}`;

  return (
    <>
      <div className="mt-3 flex gap-4" role="group">
        {([1, 7, 0] as const).map((value) => (
          <button key={value} type="button" aria-pressed={days === value} onClick={() => set({ days: value })} className={chip(days === value)}>
            {value === 1 ? dict.map.day : value === 7 ? dict.map.week : dict.map.always}
          </button>
        ))}
      </div>
      <details className="mt-3 border-y border-rule py-2">
        <summary className="cursor-pointer text-sm font-semibold">
          {dict.map.interests}
          {categories.length > 0 && <span className="text-accent"> · {categories.length}</span>}
          {province && <span className="text-accent"> · {provinces[province]}</span>}
        </summary>
        <p className="mt-1 text-sm text-muted">{dict.map.interestsHint}</p>
        {(Object.keys(categoryGroups) as CategoryGroup[]).map((group) => {
          const values = categoryGroups[group];
          return (
            <fieldset key={group} className="mt-3">
              <legend>
                <label className={`${kicker} flex items-center gap-2`}>
                  <input type="checkbox" className="accent-accent" checked={values.every((c) => categories.includes(c))} onChange={(e) => toggle(values, e.target.checked)} />
                  {dict.categoryGroups[group]}
                </label>
              </legend>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {values.map((category) => (
                  <label key={category} className="flex items-center gap-2 py-1 text-sm">
                    <input type="checkbox" className="accent-accent" checked={categories.includes(category)} onChange={(e) => toggle([category], e.target.checked)} />
                    {dict.categories[category]}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
        <label className="mt-3 block text-sm">
          {dict.composer.province}
          <select value={province} onChange={(e) => set({ province: e.target.value as Province | "" })} className={field}>
            <option value="">{dict.map.everywhere}</option>
            {Object.entries(provinces).map(([value, name]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => save(none)} className={`${quiet} mt-2`}>{dict.map.reset}</button>
      </details>

      <svg viewBox={viewBox} className="my-4 w-full" role="group" aria-label={dict.map.title}>
        {children}
        {shown.map((r) =>
          r.point ? (
            <a key={r.id} href={`/${lang}/r/${r.id}`} aria-label={`${dict.categories[r.category]}, ${provinces[r.province]}`}>
              <circle cx={r.point.x} cy={r.point.y} r={9} className="fill-paper" />
            </a>
          ) : null,
        )}
        {(Object.keys(provinces) as Province[]).map((code) => {
          const count = matching.filter((r) => r.province === code).length;
          if (!count) return null;
          const { x, y } = centres[code];
          const select = () => set({ province: province === code ? "" : code });
          return (
            <g
              key={code}
              role="button"
              tabIndex={0}
              aria-pressed={province === code}
              aria-label={`${provinces[code]}: ${count} ${dict.map.reports}`}
              onClick={select}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select();
                }
              }}
              className="cursor-pointer"
            >
              <circle cx={x} cy={y} r={32} className={province === code ? "fill-paper" : "fill-accent"} />
              <text x={x} y={y + 11} textAnchor="middle" className="fill-ink text-[32px] font-bold">{count}</text>
            </g>
          );
        })}
      </svg>
      <p className="text-sm text-muted">{dict.map.note}</p>

      <section className="mt-6 border-t border-rule">
        {province && <h2 className="mt-4 text-lg font-bold">{provinces[province]}</h2>}
        {shown.length === 0 && (
          <>
            <p className="py-4 text-muted">{dict.map.empty}</p>
            <button type="button" onClick={() => save({ ...none, days: 0 })} className={secondary}>{dict.map.reset}</button>
          </>
        )}
        <ul className="divide-y divide-rule">
          {shown.slice(0, 20).map((report) => (
            <li key={report.id}>
              <ReportCard report={report} lang={lang} dict={dict} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
