/**
 * Region grouping against the REAL vendor shape: every multi-country plan has the
 * same generic `plan_type: "region"`, so the region must come from the flag image
 * slug or the plan name. (Shapes copied from the Yesim /plans snapshot.)
 */

import { buildRegions, plansForRegion, regionKeyOf } from '../catalog';
import { resolveGeoDisplay } from '../geo';
import { newEsimRouteForPlan } from '../newEsimRoute';
import { makePlan } from './fixtures';

const IMG = (slug: string) => `https://cdn.yesim.app/flags/region/${slug}.png`;

function regionPlan(id: string, name: string, slug: string, countries: string, cents: number) {
  return makePlan({
    id,
    name,
    plan_type: 'region',
    image: IMG(slug),
    countries_included: countries,
    countryIso2: null,
    price_eur_cents: cents,
    price_display: `€${(cents / 100).toFixed(2)}`,
  });
}

const EU = 'Austria,Belgium,France,Germany,Spain';
const BALKANS = 'Albania,Bosnia and Herzegovina,Croatia,Serbia';
const LATAM = 'Argentina,Brazil,Chile,Mexico';
const GLOBAL_LITE = 'France,Germany,Japan';
const GLOBAL_PKG = 'France,Germany,Japan,Kenya,Peru';

const LIVE_LIKE = [
  regionPlan('eu-1', 'Europe 0.49GB_20250318', 'EUROPE', EU, 99),
  regionPlan('eu-2', 'Europe 7 days unlim_20250318', 'EUROPE', EU, 1999),
  regionPlan('bk-1', 'Balkans 1GB_20250318', 'BALKANS', BALKANS, 299),
  regionPlan('sea-1', 'SEA 1GB_20250318', 'SEA', 'Thailand,Vietnam', 399),
  regionPlan('me-1', 'MIDDLE EAST 1GB_20250318', 'MIDDLE', 'Qatar,Oman', 499),
  regionPlan('na-1', 'North America 1GB_20250318', 'NORTH', 'Canada,Mexico,United States', 499),
  regionPlan('la-1', 'LATAM 1GB_20250318', 'LATAM', LATAM, 599),
  regionPlan('la-2', 'Latin America 7 days unlim_20250318', 'LATIN', LATAM, 2499),
  regionPlan('as-1', 'Asia Pacific 1GB_20250318', 'ASIA', 'Japan,Korea', 499),
  regionPlan('gl-1', 'Global Lite 1GB_20250318', 'GLOBAL', GLOBAL_LITE, 799),
  regionPlan('gl-2', 'Global Package 1GB_20250318', 'GLOBAL', GLOBAL_PKG, 999),
  makePlan({ id: 'fr-1', countryIso2: 'FR', countries_included: 'France' }),
];

describe('regionKeyOf', () => {
  it('is null for country and untyped plans', () => {
    expect(regionKeyOf({ plan_type: 'country' })).toBeNull();
    expect(regionKeyOf({ plan_type: null })).toBeNull();
    expect(regionKeyOf(null)).toBeNull();
  });

  it('keeps a specific plan_type as the key (backwards compatible)', () => {
    expect(regionKeyOf({ plan_type: 'europe' })).toBe('europe');
  });

  it('derives the key from the vendor region flag image', () => {
    expect(regionKeyOf({ plan_type: 'region', image: IMG('EUROPE') })).toBe('europe');
    expect(regionKeyOf({ plan_type: 'region', image: IMG('SEA') })).toBe('south_east_asia');
    expect(regionKeyOf({ plan_type: 'region', image: IMG('MIDDLE') })).toBe('middle_east');
    expect(regionKeyOf({ plan_type: 'region', image: IMG('NORTH') })).toBe('north_america');
    expect(regionKeyOf({ plan_type: 'region', image: IMG('LATAM') })).toBe('latin_america');
    expect(regionKeyOf({ plan_type: 'region', image: IMG('LATIN') })).toBe('latin_america');
  });

  it('falls back to the plan name when there is no image (e.g. My eSIMs summaries)', () => {
    expect(regionKeyOf({ plan_type: 'region', name: 'Europe 7 days unlim_20250318' })).toBe('europe');
    expect(regionKeyOf({ plan_type: 'region', name: 'MIDDLE EAST 1GB_20250318' })).toBe('middle_east');
    expect(regionKeyOf({ plan_type: 'region', name: 'Global Package 40GB' })).toBe('global');
    expect(regionKeyOf({ plan_type: 'region', name: 'Asia Pacific 1GB' })).toBe('asia');
    expect(regionKeyOf({ plan_type: 'region', name: 'SEA 30 days' })).toBe('south_east_asia');
  });

  it('keeps an unknown region distinct instead of merging it', () => {
    expect(regionKeyOf({ plan_type: 'region', image: IMG('AFRICA') })).toBe('africa');
  });

  it('returns the generic key when nothing identifies the region', () => {
    expect(regionKeyOf({ plan_type: 'region' })).toBe('region');
  });
});

describe('buildRegions with live-shaped plans', () => {
  const regions = buildRegions(LIVE_LIKE);
  const keys = regions.map((r) => r.key).sort();

  it('creates one region per real region, not one generic "region" group', () => {
    expect(keys).toEqual(
      [
        'asia',
        'balkans',
        'europe',
        'global',
        'latin_america',
        'middle_east',
        'north_america',
        'south_east_asia',
      ].sort()
    );
  });

  it('uses readable English names', () => {
    const names = Object.fromEntries(regions.map((r) => [r.key, r.name]));
    expect(names.south_east_asia).toBe('South-East Asia');
    expect(names.middle_east).toBe('Middle East');
    expect(names.latin_america).toBe('Latin America');
  });

  it('merges vendor spellings of one region (LATAM + Latin America)', () => {
    const la = regions.find((r) => r.key === 'latin_america');
    expect(la?.planCount).toBe(2);
    expect(la?.countries).toEqual(['Argentina', 'Brazil', 'Chile', 'Mexico']);
  });

  it('lists the union of countries for a region whose plans differ', () => {
    const global = regions.find((r) => r.key === 'global');
    expect(global?.planCount).toBe(2);
    expect(global?.countryCount).toBe(5);
  });

  it('plansForRegion returns only that region\'s plans', () => {
    expect(plansForRegion(LIVE_LIKE, 'europe').map((p) => p.id).sort()).toEqual(['eu-1', 'eu-2']);
    expect(plansForRegion(LIVE_LIKE, 'region')).toEqual([]);
  });
});

describe('consumers resolve the real region', () => {
  it('resolveGeoDisplay finds the region from the plan name (eSIM list has no image)', () => {
    const geo = resolveGeoDisplay(LIVE_LIKE, {
      planType: 'region',
      planName: 'Balkans 1GB_20250318',
      fallbackTitle: 'fallback',
    });
    expect(geo).toEqual({ flag: IMG('BALKANS'), title: 'Balkans' });
  });

  it('newEsimRouteForPlan routes a generic region plan to its own region', () => {
    expect(
      newEsimRouteForPlan({ plan_type: 'region', countryIso2: null, name: 'SEA 1GB_20250318' })
    ).toEqual({ pathname: '/destinations/[id]', params: { id: 'south_east_asia', type: 'region' } });
  });
});
