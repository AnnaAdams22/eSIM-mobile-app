/**
 * Pure transforms from the backend plan list into the shapes the shopping screens
 * render: per-country destinations, regional plan groups, and the sorted plan list
 * for a single destination/region.
 *
 * RULES (see CLAUDE.md):
 *  - The app NEVER calculates prices. The "lowest price" is the backend's
 *    `price_display` string of the cheapest plan (cheapest decided by the integer
 *    `price_eur_cents`, which is used for comparison/sorting only).
 *  - The raw vendor `name` is never surfaced (see format.ts).
 *
 * Everything here is a pure function of its inputs, so it is unit-tested directly.
 */

import type { Plan } from '@/lib/api-types';
import { getContinent, type Continent } from './continents';
import { dataAmountGb } from './format';

/** Plans whose `plan_type` is exactly this are single-country plans. */
export const COUNTRY_PLAN_TYPE = 'country';

/**
 * The live vendor marks EVERY multi-country plan with this one generic
 * `plan_type` (Europe, Balkans, Asia, … are all "region"), so it cannot be the
 * grouping key on its own — see `regionKeyOf`.
 */
export const REGION_PLAN_TYPE = 'region';

/**
 * Canonical region keys. The vendor spells one region several ways across its
 * image slugs and plan names (LATAM / Latin America, Global Lite / Global
 * Package, Asia / Asia Pacific, SEA, MIDDLE, NORTH …); each maps to one key here.
 */
const REGION_ALIASES: Record<string, string> = {
  europe: 'europe',
  balkans: 'balkans',
  asia: 'asia',
  asia_pacific: 'asia',
  sea: 'south_east_asia',
  south_east_asia: 'south_east_asia',
  southeast_asia: 'south_east_asia',
  middle: 'middle_east',
  middle_east: 'middle_east',
  north: 'north_america',
  north_america: 'north_america',
  latam: 'latin_america',
  latin: 'latin_america',
  latin_america: 'latin_america',
  cis: 'cis',
  global: 'global',
  global_lite: 'global',
  global_package: 'global',
};

/** English display names for the canonical region keys (localised via `regionNames.*`). */
export const REGION_NAMES: Record<string, string> = {
  europe: 'Europe',
  balkans: 'Balkans',
  asia: 'Asia',
  south_east_asia: 'South-East Asia',
  middle_east: 'Middle East',
  north_america: 'North America',
  latin_america: 'Latin America',
  cis: 'CIS',
  global: 'Global',
};

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function canonicalRegion(slug: string): string | null {
  if (!slug) return null;
  if (REGION_ALIASES[slug]) return REGION_ALIASES[slug];
  const first = slug.split('_')[0];
  return REGION_ALIASES[first] ?? slug;
}

/** The fields `regionKeyOf` reads; catalog plans and eSIM plan summaries both fit. */
export interface RegionKeySource {
  plan_type: string | null;
  image?: string | null;
  name?: string | null;
}

/**
 * The grouping key for a regional plan ("europe", "south_east_asia", …), or null
 * for a country/untyped plan. Order:
 *  1. a specific `plan_type` (anything but "country"/"region") is used as-is;
 *  2. the region slug in the vendor flag image (`…/flags/region/EUROPE.png`);
 *  3. the leading words of the vendor name ("Europe 7 days unlim 1GB" → europe);
 *  4. otherwise the generic "region".
 */
export function regionKeyOf(plan: RegionKeySource | null | undefined): string | null {
  const type = plan?.plan_type;
  if (!type || type === COUNTRY_PLAN_TYPE) return null;
  if (type !== REGION_PLAN_TYPE) return type;

  const imageSlug = plan.image?.match(/\/region\/([A-Za-z0-9_-]+)\.[A-Za-z]+(?:\?.*)?$/)?.[1];
  const fromImage = imageSlug ? canonicalRegion(slugify(imageSlug)) : null;
  if (fromImage) return fromImage;

  const lead = plan.name?.match(/^[^\d_]+/)?.[0];
  const fromName = lead ? canonicalRegion(slugify(lead)) : null;
  return fromName ?? REGION_PLAN_TYPE;
}

/**
 * Resolves a display name for a country from its ISO2 code, given the backend's
 * English name as a fallback. Injected (rather than imported) so these transforms
 * stay pure and i18n-free: screens pass a resolver bound to the current language
 * (see `countryNameResolver`); tests and the default use the English fallback.
 */
export type CountryNameResolver = (iso2: string, fallback: string) => string;

const identityName: CountryNameResolver = (_iso2, fallback) => fallback;

export interface Destination {
  /** Uppercased ISO2 country code — the grouping key. */
  iso2: string;
  /** Display name (country name from `countries_included`, else the ISO2 code). */
  name: string;
  /** Flag image URL, or null. */
  flag: string | null;
  continent: Continent;
  planCount: number;
  /** Backend `price_display` of the cheapest plan (verbatim). */
  lowestPriceDisplay: string;
  /** Cheapest plan's `price_eur_cents` — for sorting only, never displayed. */
  lowestPriceCents: number;
}

export interface Region {
  /** Grouping key (see `regionKeyOf`). */
  key: string;
  /** Display name derived from the key. */
  name: string;
  /** Distinct country names covered by the group (localised for display). */
  countries: string[];
  /** ISO2 codes for the member countries (for cross-language search; may be empty). */
  countryCodes: string[];
  countryCount: number;
  flag: string | null;
  planCount: number;
  lowestPriceDisplay: string;
  lowestPriceCents: number;
}

/** Splits the vendor's `countries_included` string into distinct country names. */
export function splitCountries(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[,;/]/)
    .map((c) => c.trim())
    .filter(Boolean);
}

/** "country" plans with a usable ISO2 code. */
function countryPlans(plans: Plan[]): Plan[] {
  return plans.filter((p) => p.plan_type === COUNTRY_PLAN_TYPE && !!p.countryIso2);
}

/** Non-"country" plans with a usable plan_type — the regional groups. */
function regionPlans(plans: Plan[]): Plan[] {
  return plans.filter((p) => regionKeyOf(p) !== null);
}

/** The plan with the lowest `price_eur_cents` in a non-empty list. */
function cheapest(plans: Plan[]): Plan {
  return plans.reduce((min, p) => (p.price_eur_cents < min.price_eur_cents ? p : min));
}

/** Title-cases a snake/kebab/space plan_type into a display name ("europe" → "Europe"). */
function humanizeKey(key: string): string {
  return key
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * One Destination per country (keyed by ISO2), carrying the plan count and the
 * cheapest plan's display price. Sorted alphabetically by name.
 */
export function buildDestinations(
  plans: Plan[],
  resolveName: CountryNameResolver = identityName
): Destination[] {
  const groups = new Map<string, Plan[]>();

  for (const plan of countryPlans(plans)) {
    const iso2 = plan.countryIso2!.toUpperCase();
    const list = groups.get(iso2);
    if (list) list.push(plan);
    else groups.set(iso2, [plan]);
  }

  const destinations: Destination[] = [];
  for (const [iso2, group] of groups) {
    const low = cheapest(group);
    // Prefer the vendor's country name; fall back to the ISO2 code. The resolver
    // localises it (keyed by ISO2) when a translation exists, else keeps this.
    const backendName = group.find((p) => p.countries_included)?.countries_included?.trim() || iso2;
    const name = resolveName(iso2, backendName);
    const flag = group.find((p) => p.image)?.image ?? null;

    destinations.push({
      iso2,
      name,
      flag,
      continent: getContinent(iso2),
      planCount: group.length,
      lowestPriceDisplay: low.price_display,
      lowestPriceCents: low.price_eur_cents,
    });
  }

  return destinations.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * One Region per region key (see `regionKeyOf`), with the number of distinct countries
 * covered and the cheapest plan's display price. Sorted alphabetically by name.
 */
export interface RegionNameResolvers {
  /** Localise a region's display name (its `plan_type`), e.g. for a `regions.*` key. */
  regionName?: (key: string, humanized: string) => string;
  /** Localise an English member-country name for display; defaults to identity. */
  countryName?: (englishName: string) => string;
  /** Map an English member-country name to its ISO2 code (for cross-language search). */
  toIso2?: (englishName: string) => string | undefined;
}

export function buildRegions(plans: Plan[], resolvers: RegionNameResolvers = {}): Region[] {
  const { regionName, countryName = (n) => n, toIso2 } = resolvers;
  const groups = new Map<string, Plan[]>();

  for (const plan of regionPlans(plans)) {
    const key = regionKeyOf(plan)!;
    const list = groups.get(key);
    if (list) list.push(plan);
    else groups.set(key, [plan]);
  }

  const regions: Region[] = [];
  for (const [key, group] of groups) {
    const low = cheapest(group);
    const countrySet = new Set<string>();
    const codeSet = new Set<string>();
    for (const plan of group) {
      for (const country of splitCountries(plan.countries_included)) {
        // Localise the member name for display; keep its ISO2 for search.
        countrySet.add(countryName(country));
        const iso2 = toIso2?.(country);
        if (iso2) codeSet.add(iso2.toUpperCase());
      }
    }
    const countries = [...countrySet].sort((a, b) => a.localeCompare(b));
    const flag = group.find((p) => p.image)?.image ?? null;
    const humanized = REGION_NAMES[key] ?? humanizeKey(key);

    regions.push({
      key,
      name: regionName ? regionName(key, humanized) : humanized,
      countries,
      countryCodes: [...codeSet],
      countryCount: countries.length,
      flag,
      planCount: group.length,
      lowestPriceDisplay: low.price_display,
      lowestPriceCents: low.price_eur_cents,
    });
  }

  return regions.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Sorts plans for display on a detail screen: smallest data first, then shortest
 * duration, then cheapest. Returns a new array (does not mutate the input).
 */
export function sortPlansForDisplay(plans: Plan[]): Plan[] {
  return [...plans].sort((a, b) => {
    // Compare by equality first: `Infinity - Infinity` is NaN, which would break
    // the comparator when two unlimited plans differ only in duration.
    const dataA = dataAmountGb(a.data);
    const dataB = dataAmountGb(b.data);
    if (dataA !== dataB) return dataA - dataB;

    const daysDiff = (a.days ?? 0) - (b.days ?? 0);
    if (daysDiff !== 0) return daysDiff;

    return a.price_eur_cents - b.price_eur_cents;
  });
}

/** All country plans for an ISO2 code, sorted for display. */
export function plansForDestination(plans: Plan[], iso2: string): Plan[] {
  const target = iso2.toUpperCase();
  const matching = countryPlans(plans).filter((p) => p.countryIso2!.toUpperCase() === target);
  return sortPlansForDisplay(matching);
}

/** All plans for a region key (see `regionKeyOf`), sorted for display. */
export function plansForRegion(plans: Plan[], key: string): Plan[] {
  const matching = regionPlans(plans).filter((p) => regionKeyOf(p) === key);
  return sortPlansForDisplay(matching);
}

/** Groups destinations by continent, preserving the per-group alphabetical order. */
export function destinationsByContinent(
  destinations: Destination[]
): Record<Continent, Destination[]> {
  const result = {} as Record<Continent, Destination[]>;
  for (const dest of destinations) {
    (result[dest.continent] ??= []).push(dest);
  }
  return result;
}

/** Count of distinct destinations per continent. */
export function continentCounts(destinations: Destination[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const dest of destinations) {
    counts[dest.continent] = (counts[dest.continent] ?? 0) + 1;
  }
  return counts;
}
