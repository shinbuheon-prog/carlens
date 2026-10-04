// Phase 2 catalog / Discovery shapes (0018, 02 §3.4, 00 D-80~D-88). Public views return these rows; seed CSVs are
// checked against the *Csv schemas before anything is written.
import { z } from 'zod';
import { VEHICLE_TIER, DISCOVERY_EDGE_TYPE, GARAGE_SURFACE } from './enums';

export const VehicleTier = z.enum(VEHICLE_TIER);
export const DiscoveryEdgeType = z.enum(DISCOVERY_EDGE_TYPE);
export const GarageSurface = z.enum(GARAGE_SURFACE);

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const https = z.string().url().refine((u) => u.startsWith('https://'), 'https only');

// v_discover_cards
export const DiscoverCard = z.object({
  generation_id: z.string().uuid(),
  generation_slug: slug,
  generation_code: z.string(),
  brand_slug: slug,
  brand_name: z.string(),
  brand_name_ko: z.string().nullable(),
  model_slug: slug,
  model_name: z.string(),
  model_name_ko: z.string().nullable(),
  segment_code: z.string().nullable(),
  body_type: z.string().nullable(),
  tier: VehicleTier,
  start_price: z.coerce.number().nullable(),
  top_price: z.coerce.number().nullable(),
  priced_trim_count: z.number().int(),
  prices_verified_at: z.string().nullable(),
  image_storage_path: z.string().nullable(),
  image_url: z.string().nullable(),
  image_license: z.string().nullable(),
  image_author: z.string().nullable(),
  image_source_page_url: z.string().nullable(),
  has_review_intelligence: z.boolean(),
  listed_at: z.string(),
  prices_vat_not_stated: z.boolean(), // D-90: shown as "VAT 표기 없음"
  fuels: z.array(z.string()).nullable(), // fuels of the priced KR trims (attribute rows on /discover)
});
export type DiscoverCard = z.infer<typeof DiscoverCard>;

// D-83: photo rows the seed may load (human_checked is never set by a seed; a signed-in editor does that)
export const LICENSES = ['CC0', 'PD', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'CC BY-SA 3.0 de', 'UNSPLASH', 'PEXELS', 'OEM_MEDIA'] as const; // 3.0 de: D-83 2026-10-04
export const VehicleImageCsv = z.object({
  generation_slug: slug,
  image_url: https.optional().or(z.literal('')),
  storage_path: z.string().optional().or(z.literal('')),
  source_page_url: https,
  license: z.enum(LICENSES),
  license_url: https.optional().or(z.literal('')),
  author: z.string().optional(),
  changes: z.string().optional(),
  alt_ko: z.string().optional(),
  sort_order: z.coerce.number().int().optional(),
  retrieved_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).refine((r) => !!(r.image_url || r.storage_path), 'image_url or storage_path')
  .refine((r) => r.license !== 'OEM_MEDIA' || !r.source_page_url.includes('wikimedia.org'), 'OEM_MEDIA must come from a manufacturer media page')
  // D-83 (2026-10-04): CC/PD from Commons or Flickr; Unsplash / Pexels free photos under their own licenses
  .refine((r) => r.license === 'OEM_MEDIA' || (r.license === 'UNSPLASH' ? r.source_page_url.startsWith('https://unsplash.com/photos/')
    : r.license === 'PEXELS' ? r.source_page_url.startsWith('https://www.pexels.com/photo/')
    : /^https:\/\/(commons\.wikimedia\.org|www\.flickr\.com)\//.test(r.source_page_url)), 'photo source does not match its license (D-83)')
  .refine((r) => !/plus\.unsplash\.com|istockphoto|gettyimages/.test(r.image_url ?? ''), 'paid/stock images are not allowed (D-83)');
export type VehicleImageCsv = z.infer<typeof VehicleImageCsv>;

export const DiscoveryEdgeCsv = z.object({
  from_generation_slug: slug,
  to_generation_slug: slug,
  edge_type: DiscoveryEdgeType,
  rank: z.coerce.number().int().optional(),
}).refine((r) => r.from_generation_slug !== r.to_generation_slug, 'no self edge');
export type DiscoveryEdgeCsv = z.infer<typeof DiscoveryEdgeCsv>;

// D-93: official KR specs per trim, as stated by the manufacturer / importer (no unit conversion, blank = not stated)
export const TRIM_SPEC_KEYS = ['length_mm', 'width_mm', 'height_mm', 'wheelbase_mm', 'curb_weight_kg', 'seats', 'trunk_l', 'power_ps', 'torque_kgm', 'torque_nm',
  'accel_0_100_s', 'top_speed_kmh', 'fuel_economy_kmpl', 'ev_efficiency_kmkwh', 'ev_range_km', 'battery_kwh'] as const;
export type TrimSpecKey = (typeof TRIM_SPEC_KEYS)[number];
export type TrimSpecs = Partial<Record<TrimSpecKey, number>> & { note?: string }; // note: basis as stated (e.g. system vs engine output)
