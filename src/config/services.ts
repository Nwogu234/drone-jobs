import { MARKETS, type MarketCode } from "./markets";

export type ServiceSlug =
  | "roof-inspection"
  | "thermal-solar"
  | "construction-progress"
  | "aerial-photography"
  | "lidar-topographic";

export interface Service {
  slug: ServiceSlug;
  name: string;
  shortName: string;
  /** Lower-case phrase used mid-sentence, e.g. "roof inspection". */
  keyword: string;
  icon: string;
  summary: string;
  deliverables: string[];
  useCases: string[];
  typicalTurnaround: string;
  /** Typical single-site job price range in GBP (the base market). */
  basePriceGBP: { from: number; to: number };
  /**
   * Localized rate multiplier per market. Converts the GBP base range into a
   * typical local-currency range. It blends the exchange rate with local
   * market day rates, so it is not a pure FX conversion.
   */
  rateMultipliers: Record<MarketCode, number>;
}

/** Baseline local-market multipliers applied to GBP base prices. */
export const BASE_RATE_MULTIPLIERS: Record<MarketCode, number> = {
  uk: 1,
  ca: 1.75,
  au: 1.95,
  ie: 1.2,
  ae: 4.6,
  za: 14,
  de: 1.2,
  ng: 850,
};

function multipliers(overrides: Partial<Record<MarketCode, number>> = {}): Record<MarketCode, number> {
  return { ...BASE_RATE_MULTIPLIERS, ...overrides };
}

export const SERVICES: Record<ServiceSlug, Service> = {
  "roof-inspection": {
    slug: "roof-inspection",
    name: "Commercial & Residential Roof Inspection",
    shortName: "Roof Inspection",
    keyword: "drone roof inspection",
    icon: "🏠",
    summary:
      "High-resolution drone roof surveys that find slipped tiles, failed flashing, ponding water and storm damage without scaffolding or a cherry picker.",
    deliverables: [
      "Geo-tagged 4K stills of every roof elevation",
      "Annotated defect report (PDF) with severity ratings",
      "Close-up imagery of chimneys, gutters, flashing and rooflights",
      "Raw image set for your surveyor, insurer or contractor",
    ],
    useCases: [
      "Pre-purchase and dilapidation surveys",
      "Insurance claims and storm damage evidence",
      "Planned maintenance for commercial and industrial units",
      "Leak tracing on flat and pitched roofs",
    ],
    typicalTurnaround: "Report within 24 to 48 hours of the flight",
    basePriceGBP: { from: 180, to: 450 },
    rateMultipliers: multipliers({ ng: 800 }),
  },
  "thermal-solar": {
    slug: "thermal-solar",
    name: "Thermal Imaging & Solar Panel Survey",
    shortName: "Thermal & Solar Survey",
    keyword: "thermal drone survey",
    icon: "🌡️",
    summary:
      "Radiometric thermal drone surveys that pinpoint faulty solar cells, hot spots, heat loss and trapped moisture across roofs and solar arrays.",
    deliverables: [
      "Radiometric thermal imagery paired with RGB stills",
      "Fault map with the location of each anomaly",
      "Solar module fault classification report",
      "Heat loss and moisture ingress findings for building envelopes",
    ],
    useCases: [
      "Solar farm and rooftop PV commissioning and O&M",
      "Warranty and performance claims on PV modules",
      "Building heat loss and insulation surveys",
      "Flat roof moisture and leak detection",
    ],
    typicalTurnaround: "Fault report within 2 to 4 working days",
    basePriceGBP: { from: 350, to: 950 },
    rateMultipliers: multipliers({ ae: 5, au: 2.05 }),
  },
  "construction-progress": {
    slug: "construction-progress",
    name: "Construction Site Monitoring & Orthomosaic Mapping",
    shortName: "Construction Monitoring",
    keyword: "construction drone survey",
    icon: "🏗️",
    summary:
      "Repeatable drone flights that give project teams orthomosaic maps, progress photos and stockpile volumes on a weekly or monthly schedule.",
    deliverables: [
      "Georeferenced orthomosaic map of the full site",
      "Progress photo and video set from fixed viewpoints",
      "Stockpile volume and cut/fill measurements",
      "Outputs ready for CAD, BIM and GIS tools",
    ],
    useCases: [
      "Weekly or monthly progress reporting to stakeholders",
      "Earthworks and stockpile volume tracking",
      "Contractor valuation and dispute evidence",
      "Site logistics and health and safety planning",
    ],
    typicalTurnaround: "Maps and media within 48 hours of each visit",
    basePriceGBP: { from: 300, to: 850 },
    rateMultipliers: multipliers({ ae: 5 }),
  },
  "aerial-photography": {
    slug: "aerial-photography",
    name: "Commercial Real Estate & Property Aerial Media",
    shortName: "Aerial Photography & Video",
    keyword: "drone aerial photography",
    icon: "📸",
    summary:
      "Aerial photos and 4K video that show commercial property, land and developments in context for listings, investor packs and marketing.",
    deliverables: [
      "Edited high-resolution aerial stills",
      "4K video clips or a finished edit",
      "Boundary and context shots showing access and surroundings",
      "Full commercial usage licence for the media",
    ],
    useCases: [
      "Commercial property and land listings",
      "Development marketing and investor updates",
      "Hotel, venue and estate promotion",
      "Planning applications and site context imagery",
    ],
    typicalTurnaround: "Edited media within 2 to 3 working days",
    basePriceGBP: { from: 150, to: 500 },
    rateMultipliers: multipliers({ ng: 800 }),
  },
  "lidar-topographic": {
    slug: "lidar-topographic",
    name: "LiDAR & Topographical Land Survey",
    shortName: "LiDAR & Topographic Survey",
    keyword: "drone LiDAR survey",
    icon: "🛰️",
    summary:
      "Drone LiDAR and photogrammetry surveys that produce survey-grade point clouds, terrain models and contours, even under vegetation.",
    deliverables: [
      "Classified LiDAR point cloud (LAS/LAZ)",
      "Digital terrain and surface models (DTM/DSM)",
      "Contour lines and topographic plans for CAD",
      "Accuracy report tied to ground control points",
    ],
    useCases: [
      "Topographic surveys for design and planning",
      "Land development and feasibility studies",
      "Flood modelling and drainage design",
      "Quarry, mine and forestry surveys",
    ],
    typicalTurnaround: "Processed data within 5 to 7 working days",
    basePriceGBP: { from: 900, to: 2800 },
    rateMultipliers: multipliers({ ae: 5, ng: 900, za: 15 }),
  },
};

export const SERVICE_SLUGS = Object.keys(SERVICES) as ServiceSlug[];
export const SERVICE_LIST: Service[] = SERVICE_SLUGS.map((slug) => SERVICES[slug]);

export function isServiceSlug(value: unknown): value is ServiceSlug {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SERVICES, value);
}

export function getService(slug: string | undefined | null): Service | undefined {
  return isServiceSlug(slug) ? SERVICES[slug] : undefined;
}

function niceRound(value: number): number {
  let step = 5;
  if (value >= 100000) step = 5000;
  else if (value >= 10000) step = 500;
  else if (value >= 1000) step = 50;
  else if (value >= 100) step = 10;
  return Math.max(step, Math.round(value / step) * step);
}

export interface PriceRange {
  from: number;
  to: number;
}

export function getPriceRange(slug: ServiceSlug, marketCode: MarketCode): PriceRange {
  const service = SERVICES[slug];
  const multiplier = service.rateMultipliers[marketCode];
  return {
    from: niceRound(service.basePriceGBP.from * multiplier),
    to: niceRound(service.basePriceGBP.to * multiplier),
  };
}

export function formatMoney(amount: number, marketCode: MarketCode): string {
  return `${MARKETS[marketCode].currency}${amount.toLocaleString("en-GB")}`;
}

export function formatPriceRange(slug: ServiceSlug, marketCode: MarketCode): string {
  const range = getPriceRange(slug, marketCode);
  return `${formatMoney(range.from, marketCode)} to ${formatMoney(range.to, marketCode)}`;
}

export const URGENCY_OPTIONS = [
  { value: "asap", label: "ASAP (within 48 hours)" },
  { value: "this-week", label: "This week" },
  { value: "two-weeks", label: "Within 2 weeks" },
  { value: "this-month", label: "Within a month" },
  { value: "flexible", label: "Flexible / just pricing up" },
] as const;

export type UrgencyValue = (typeof URGENCY_OPTIONS)[number]["value"];

export function isUrgency(value: unknown): value is UrgencyValue {
  return typeof value === "string" && URGENCY_OPTIONS.some((u) => u.value === value);
}

export function urgencyLabel(value: string): string {
  return URGENCY_OPTIONS.find((u) => u.value === value)?.label ?? value;
}
