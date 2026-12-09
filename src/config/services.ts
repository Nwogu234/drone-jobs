import { MARKETS, type MarketCode } from "./markets";

export type ServiceSlug =
  | "roof-inspection"
  | "thermal-solar"
  | "construction-progress"
  | "aerial-photography"
  | "lidar-topographic"
  | "wedding-event-filming"
  | "film-tv-production"
  | "gutter-chimney-inspection"
  | "facade-inspection"
  | "insurance-claims-survey"
  | "wind-turbine-inspection"
  | "telecom-mast-inspection"
  | "power-line-inspection"
  | "bridge-inspection"
  | "confined-space-inspection"
  | "stockpile-volume-survey"
  | "3d-modelling"
  | "agricultural-survey"
  | "crop-spraying"
  | "tree-survey";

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
  /** Which of the five core illustrations this service borrows. Core services draw their own. */
  artFrom?: CoreServiceSlug;
}

/** The original five services, shown first everywhere and given pages in every town. */
export const CORE_SERVICE_SLUGS = [
  "roof-inspection",
  "thermal-solar",
  "construction-progress",
  "aerial-photography",
  "lidar-topographic",
] as const;
export type CoreServiceSlug = (typeof CORE_SERVICE_SLUGS)[number];

export function isCoreService(slug: string): boolean {
  return (CORE_SERVICE_SLUGS as readonly string[]).includes(slug);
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
  /** US drone work is priced a little above the UK in dollars (a judgement, not an exchange rate). */
  us: 1.4,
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
  "wedding-event-filming": {
    slug: "wedding-event-filming",
    name: "Wedding & Event Drone Filming",
    shortName: "Wedding & Event Filming",
    keyword: "wedding drone videography",
    icon: "🎉",
    summary:
      "Aerial photos and cinematic drone video of weddings, festivals, corporate events and sports days, flown safely around guests and venues.",
    deliverables: [
      "Edited aerial highlight clip in 4K",
      "Aerial stills of the venue, guests and key moments",
      "Raw drone footage for your videographer to edit",
      "Venue airspace check and flight plan",
    ],
    useCases: [
      "Wedding ceremonies, receptions and venue reveals",
      "Festivals, concerts and outdoor events",
      "Corporate launches and team events",
      "Sports days, races and charity events",
    ],
    typicalTurnaround: "Edited clips within 1 to 3 weeks of the event",
    basePriceGBP: { from: 250, to: 900 },
    rateMultipliers: multipliers(),
    artFrom: "aerial-photography",
  },
  "film-tv-production": {
    slug: "film-tv-production",
    name: "Film, TV & Commercial Aerial Cinematography",
    shortName: "Film & TV Aerial Filming",
    keyword: "aerial filming drone",
    icon: "🎬",
    summary:
      "Cinematic drone filming for films, TV, adverts and music videos, with permissions, risk assessments and crew coordination handled by the pilot.",
    deliverables: [
      "Cinema-grade aerial footage in 4K, 5K or 6K",
      "Log or RAW footage ready for colour grading",
      "Shot list planning and location airspace checks",
      "Permissions, risk assessment and method statement",
    ],
    useCases: [
      "Feature films, documentaries and TV series",
      "TV and online adverts",
      "Music videos and brand films",
      "Tourism and destination marketing",
    ],
    typicalTurnaround: "Footage handed over on the shoot day or within 48 hours",
    basePriceGBP: { from: 600, to: 2500 },
    rateMultipliers: multipliers(),
    artFrom: "aerial-photography",
  },
  "gutter-chimney-inspection": {
    slug: "gutter-chimney-inspection",
    name: "Gutter & Chimney Drone Inspection",
    shortName: "Gutter & Chimney Inspection",
    keyword: "drone gutter inspection",
    icon: "🧱",
    summary:
      "Quick, low-cost drone checks of gutters, chimneys, flashing and hard-to-see roof details for homeowners, landlords and roofers.",
    deliverables: [
      "Close-up photos of gutters, downpipes and chimney stacks",
      "Short video walkaround of the roofline",
      "Marked-up photos showing blockages and damage",
      "Images ready to send to your roofer or insurer",
    ],
    useCases: [
      "Blocked or overflowing gutters",
      "Chimney pots, stacks and flaunching checks",
      "Damp patches and leaks after heavy rain",
      "Landlord and pre-sale property checks",
    ],
    typicalTurnaround: "Photos the same day or next day",
    basePriceGBP: { from: 99, to: 250 },
    rateMultipliers: multipliers(),
    artFrom: "roof-inspection",
  },
  "facade-inspection": {
    slug: "facade-inspection",
    name: "Building Facade & High-Rise Inspection",
    shortName: "Facade Inspection",
    keyword: "drone facade inspection",
    icon: "🏢",
    summary:
      "Close-up drone surveys of building facades, cladding, windows and high-rise elevations, without abseil teams or mast climbers.",
    deliverables: [
      "High-resolution images of every elevation",
      "Defect log with locations of cracks, spalling and failed sealant",
      "Optional thermal imaging for heat loss and moisture",
      "Stitched elevation images for surveyors and engineers",
    ],
    useCases: [
      "Cladding and fire safety surveys",
      "Planned maintenance on office and residential blocks",
      "Listed building and heritage condition surveys",
      "Pre-purchase and dilapidation surveys",
    ],
    typicalTurnaround: "Report within 3 to 5 working days",
    basePriceGBP: { from: 350, to: 1200 },
    rateMultipliers: multipliers(),
    artFrom: "roof-inspection",
  },
  "insurance-claims-survey": {
    slug: "insurance-claims-survey",
    name: "Insurance Claim & Storm Damage Survey",
    shortName: "Insurance & Storm Damage",
    keyword: "drone storm damage survey",
    icon: "⛈️",
    summary:
      "Fast drone surveys that record storm, fire and flood damage for insurance claims and loss adjusters, with dated and geo-tagged evidence.",
    deliverables: [
      "Dated, geo-tagged photos of all damage",
      "Overview shots showing the whole property in context",
      "Short evidence report for your insurer or loss adjuster",
      "Before-repair record for disputes",
    ],
    useCases: [
      "Storm and wind damage to roofs",
      "Fire and flood damage assessment",
      "Loss adjusting on large or unsafe sites",
      "Evidence for disputed claims",
    ],
    typicalTurnaround: "Photos within 24 hours, report within 48 hours",
    basePriceGBP: { from: 180, to: 600 },
    rateMultipliers: multipliers(),
    artFrom: "roof-inspection",
  },
  "wind-turbine-inspection": {
    slug: "wind-turbine-inspection",
    name: "Wind Turbine Blade Inspection",
    shortName: "Wind Turbine Inspection",
    keyword: "drone wind turbine inspection",
    icon: "🌬️",
    summary:
      "Drone inspections of wind turbine blades, towers and nacelles that find leading-edge erosion, cracks and lightning damage without rope access.",
    deliverables: [
      "High-resolution images of every blade surface",
      "Defect report with blade, side and radius position",
      "Severity grading for each finding",
      "Comparison against previous inspections where available",
    ],
    useCases: [
      "Annual and end-of-warranty blade inspections",
      "Lightning strike and storm damage checks",
      "Single turbines on farms and businesses",
      "Onshore wind farm maintenance programmes",
    ],
    typicalTurnaround: "Report within 3 to 5 working days",
    basePriceGBP: { from: 450, to: 1500 },
    rateMultipliers: multipliers({ ae: 5 }),
    artFrom: "thermal-solar",
  },
  "telecom-mast-inspection": {
    slug: "telecom-mast-inspection",
    name: "Telecom Mast & Tower Inspection",
    shortName: "Telecom Mast Inspection",
    keyword: "drone telecom mast inspection",
    icon: "📡",
    summary:
      "Drone surveys of telecom masts, rooftop sites and towers that record antennas, mounts and corrosion for audits and upgrade planning.",
    deliverables: [
      "360-degree imagery of the mast and all equipment",
      "Antenna height, azimuth and tilt records",
      "Corrosion and structural defect photos",
      "3D model of the site on request",
    ],
    useCases: [
      "Site audits before 5G upgrades",
      "Structural and corrosion surveys",
      "Asset records for tower owners",
      "Rooftop site surveys",
    ],
    typicalTurnaround: "Data within 2 to 4 working days",
    basePriceGBP: { from: 400, to: 1200 },
    rateMultipliers: multipliers({ ae: 5 }),
    artFrom: "construction-progress",
  },
  "power-line-inspection": {
    slug: "power-line-inspection",
    name: "Power Line & Utility Inspection",
    shortName: "Power Line Inspection",
    keyword: "drone power line inspection",
    icon: "⚡",
    summary:
      "Drone patrols of power lines, poles and substations with visual and thermal cameras to find damaged insulators, hot joints and vegetation risks.",
    deliverables: [
      "Visual and thermal images of every structure",
      "Fault list with GPS locations",
      "Vegetation encroachment report",
      "Data ready for your asset management system",
    ],
    useCases: [
      "Overhead line and pole condition surveys",
      "Substation thermal inspections",
      "Storm damage patrols",
      "Vegetation management planning",
    ],
    typicalTurnaround: "Report within 3 to 7 working days",
    basePriceGBP: { from: 700, to: 2500 },
    rateMultipliers: multipliers({ ae: 5 }),
    artFrom: "thermal-solar",
  },
  "bridge-inspection": {
    slug: "bridge-inspection",
    name: "Bridge, Dam & Infrastructure Inspection",
    shortName: "Bridge & Infrastructure",
    keyword: "drone bridge inspection",
    icon: "🌉",
    summary:
      "Detailed drone inspections of bridges, viaducts, dams, chimneys and other large structures, reducing road closures and work at height.",
    deliverables: [
      "Close-up imagery of decks, bearings, piers and joints",
      "Defect report referenced to the structure",
      "3D model or point cloud of the structure on request",
      "Records for principal and general inspections",
    ],
    useCases: [
      "Highway and rail bridge inspections",
      "Dam and reservoir structure surveys",
      "Industrial chimney and stack inspections",
      "Port, harbour and sea wall surveys",
    ],
    typicalTurnaround: "Report within 5 to 10 working days",
    basePriceGBP: { from: 800, to: 2800 },
    rateMultipliers: multipliers({ ae: 5, ng: 900, za: 15 }),
    artFrom: "construction-progress",
  },
  "confined-space-inspection": {
    slug: "confined-space-inspection",
    name: "Confined Space & Internal Inspection",
    shortName: "Confined Space Inspection",
    keyword: "confined space drone inspection",
    icon: "🛢️",
    summary:
      "Caged drones that fly inside tanks, boilers, silos, sewers and ducts, so engineers can inspect without sending people into confined spaces.",
    deliverables: [
      "Internal video and stills with lighting",
      "Defect locations mapped inside the asset",
      "3D model of the interior on request",
      "Footage for your inspection engineer",
    ],
    useCases: [
      "Storage tanks, silos and vessels",
      "Boilers, furnaces and chimneys",
      "Sewers, culverts and tunnels",
      "Roof voids and building interiors",
    ],
    typicalTurnaround: "Footage on the day, report within 5 working days",
    basePriceGBP: { from: 900, to: 2800 },
    rateMultipliers: multipliers({ ae: 5, ng: 900, za: 15 }),
    artFrom: "construction-progress",
  },
  "stockpile-volume-survey": {
    slug: "stockpile-volume-survey",
    name: "Stockpile & Quarry Volume Survey",
    shortName: "Stockpile Volume Survey",
    keyword: "drone stockpile survey",
    icon: "⛰️",
    summary:
      "Drone surveys that measure stockpile, quarry and landfill volumes in a single flight, safer and faster than walking the piles with GPS.",
    deliverables: [
      "Volume report for each stockpile",
      "Orthomosaic map and 3D surface model",
      "Change in volume since the last survey",
      "Data in CSV, PDF and CAD formats",
    ],
    useCases: [
      "Monthly stock reconciliation for aggregates",
      "Quarry and mine extraction tracking",
      "Landfill airspace surveys",
      "Earthworks cut and fill checks",
    ],
    typicalTurnaround: "Volume report within 2 working days",
    basePriceGBP: { from: 400, to: 1200 },
    rateMultipliers: multipliers({ ae: 5 }),
    artFrom: "construction-progress",
  },
  "3d-modelling": {
    slug: "3d-modelling",
    name: "3D Modelling & Digital Twin Capture",
    shortName: "3D Modelling",
    keyword: "drone 3D modelling",
    icon: "🧊",
    summary:
      "Drone photogrammetry that turns buildings, sites and structures into measurable 3D models and digital twins for design, planning and records.",
    deliverables: [
      "Textured 3D mesh (OBJ, FBX or similar)",
      "Point cloud for CAD and BIM",
      "Online viewer link to share the model",
      "Measured elevations and roof plans on request",
    ],
    useCases: [
      "Architectural design and planning applications",
      "Heritage and listed building records",
      "Digital twins for facilities management",
      "Visualisation for developers and investors",
    ],
    typicalTurnaround: "Model within 3 to 7 working days",
    basePriceGBP: { from: 500, to: 2000 },
    rateMultipliers: multipliers(),
    artFrom: "lidar-topographic",
  },
  "agricultural-survey": {
    slug: "agricultural-survey",
    name: "Agricultural & Crop Health Survey",
    shortName: "Agricultural Survey",
    keyword: "drone crop survey",
    icon: "🌾",
    summary:
      "Multispectral drone surveys that map crop health, drainage problems and plant counts, so farmers can target inputs where they are needed.",
    deliverables: [
      "NDVI and crop health maps for each field",
      "High-resolution orthomosaic of the farm",
      "Problem areas flagged for scouting",
      "Prescription maps for variable-rate application",
    ],
    useCases: [
      "Crop health and disease monitoring",
      "Drainage and waterlogging surveys",
      "Plant counts and establishment checks",
      "Crop damage evidence for insurance",
    ],
    typicalTurnaround: "Maps within 1 to 3 working days",
    basePriceGBP: { from: 250, to: 900 },
    rateMultipliers: multipliers(),
    artFrom: "lidar-topographic",
  },
  "crop-spraying": {
    slug: "crop-spraying",
    name: "Drone Crop Spraying & Spreading",
    shortName: "Crop Spraying",
    keyword: "drone crop spraying",
    icon: "💧",
    summary:
      "Spray drones that apply crop protection, fertiliser and seed precisely, reaching steep, wet or small fields that ground machines struggle with.",
    deliverables: [
      "Spraying or spreading by licensed spray-drone operators",
      "Flight logs and application records",
      "Coverage map of the treated area",
      "Advice on permissions and buffer zones",
    ],
    useCases: [
      "Fungicide and herbicide application",
      "Fertiliser and cover crop seed spreading",
      "Steep, wet or hard-to-reach fields",
      "Vineyards, orchards and specialist crops",
    ],
    typicalTurnaround: "Booked to fit weather and crop windows",
    basePriceGBP: { from: 400, to: 1500 },
    rateMultipliers: multipliers(),
    artFrom: "lidar-topographic",
  },
  "tree-survey": {
    slug: "tree-survey",
    name: "Tree, Forestry & Ecology Survey",
    shortName: "Tree & Forestry Survey",
    keyword: "drone tree survey",
    icon: "🌳",
    summary:
      "Drone surveys of trees, woodland and habitats for tree health, canopy height, ash dieback, ecology and biodiversity reporting.",
    deliverables: [
      "Orthomosaic and canopy height model",
      "Tree count and crown size data",
      "Close-up imagery of individual trees",
      "Maps ready for ecologists and arborists",
    ],
    useCases: [
      "Ash dieback and tree health surveys",
      "Woodland management and felling plans",
      "Ecology and biodiversity net gain baselines",
      "Tree risk surveys near roads and railways",
    ],
    typicalTurnaround: "Data within 3 to 5 working days",
    basePriceGBP: { from: 350, to: 1200 },
    rateMultipliers: multipliers(),
    artFrom: "lidar-topographic",
  },
};

export const SERVICE_SLUGS = Object.keys(SERVICES) as ServiceSlug[];
export const SERVICE_LIST: Service[] = SERVICE_SLUGS.map((slug) => SERVICES[slug]);
export const CORE_SERVICE_LIST: Service[] = SERVICE_LIST.filter((s) => isCoreService(s.slug));
export const MORE_SERVICE_LIST: Service[] = SERVICE_LIST.filter((s) => !isCoreService(s.slug));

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
