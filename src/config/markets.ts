import { TOWNS } from "./towns";
export type MarketCode = "uk" | "ca" | "au" | "ie" | "ae" | "za" | "de" | "ng" | "us";

export interface City {
  name: string;
  slug: string;
  latitude: number;
  longitude: number;
  /** True for search-only towns from `towns.ts`; false or missing for dispatch hubs. */
  town?: boolean;
}

export interface Market {
  code: MarketCode;
  /** ISO 3166-1 alpha-2 code used by OpenStreetMap Nominatim (`countrycodes`). */
  isoCode: string;
  name: string;
  /** Name as used mid-sentence, e.g. "the United Kingdom". */
  nameInSentence: string;
  flag: string;
  /** Currency prefix exactly as displayed before an amount. */
  currency: string;
  regulator: string;
  regulatorShort: string;
  insurance: string;
  certificationLevels: string[];
  licensePlaceholder: string;
  licenseLabel: string;
  postalCodeLabel: string;
  postalCodePlaceholder: string;
  phonePlaceholder: string;
  /** Browser locale regions that should default to this market. */
  localeRegions: string[];
  /** What a client should ask a pilot to evidence before a commercial flight. */
  compliance: string[];
  cities: City[];
}

function city(name: string, latitude: number, longitude: number): City {
  return {
    name,
    slug: name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    latitude,
    longitude,
  };
}

export const MARKETS: Record<MarketCode, Market> = {
  uk: {
    code: "uk",
    isoCode: "gb",
    name: "United Kingdom",
    nameInSentence: "the United Kingdom",
    flag: "🇬🇧",
    currency: "£",
    regulator: "CAA (GVC / A2 CofC)",
    regulatorShort: "CAA",
    insurance: "EC 785/2004 Commercial Liability",
    certificationLevels: [
      "GVC (General VLOS Certificate)",
      "A2 CofC",
      "GVC + A2 CofC",
      "Operational Authorisation holder (PDRA01)",
    ],
    licenseLabel: "CAA Operator ID",
    licensePlaceholder: "e.g. GBR-OP-XXXXXXXXXXXX",
    postalCodeLabel: "Postcode",
    postalCodePlaceholder: "e.g. EN1 3XY",
    phonePlaceholder: "+44 7700 900123",
    localeRegions: ["GB", "UK"],
    compliance: [
      "A valid CAA Operator ID displayed on the aircraft and a Flyer ID for the remote pilot.",
      "A GVC with a current CAA Operational Authorisation for Specific category work, or an A2 CofC for Open category flights close to people.",
      "Commercial liability insurance that meets EC 785/2004, with a certificate naming the operator.",
      "A site-specific risk assessment covering airspace, people and property nearby.",
      "Permission from NATS or the aerodrome for any flight inside a Flight Restriction Zone.",
    ],
    cities: [
      city("London", 51.5074, -0.1278),
      city("Enfield", 51.6523, -0.0807),
      city("Manchester", 53.4808, -2.2426),
      city("Birmingham", 52.4862, -1.8904),
      city("Leeds", 53.8008, -1.5491),
      city("Glasgow", 55.8642, -4.2518),
      city("Bristol", 51.4545, -2.5879),
      city("Edinburgh", 55.9533, -3.1883),
      city("Liverpool", 53.4084, -2.9916),
      city("Sheffield", 53.3811, -1.4701),
    ],
  },
  ca: {
    code: "ca",
    isoCode: "ca",
    name: "Canada",
    nameInSentence: "Canada",
    flag: "🇨🇦",
    currency: "CAD $",
    regulator: "Transport Canada (Advanced / Basic)",
    regulatorShort: "Transport Canada",
    insurance: "$1M+ Aviation Liability",
    certificationLevels: [
      "Pilot Certificate - Advanced Operations",
      "Pilot Certificate - Basic Operations",
      "Advanced Operations + SFOC holder",
    ],
    licenseLabel: "Transport Canada Pilot Certificate number",
    licensePlaceholder: "e.g. PC-XXXXXXXXXX",
    postalCodeLabel: "Postal code",
    postalCodePlaceholder: "e.g. M5V 3L9",
    phonePlaceholder: "+1 416 555 0123",
    localeRegions: ["CA"],
    compliance: [
      "A Transport Canada Pilot Certificate. Advanced Operations is needed for controlled airspace and for flights near or over people.",
      "A Transport Canada registration number marked on every drone between 250 g and 25 kg.",
      "NAV CANADA authorisation (NAV Drone) for flights in controlled airspace.",
      "Aviation liability insurance of at least $1M, with a certificate on request.",
      "A site survey that covers airspace class, obstacles, bystanders and emergency procedures.",
    ],
    cities: [
      city("Toronto", 43.6532, -79.3832),
      city("Vancouver", 49.2827, -123.1207),
      city("Calgary", 51.0447, -114.0719),
      city("Montreal", 45.5019, -73.5674),
      city("Ottawa", 45.4215, -75.6972),
      city("Edmonton", 53.5461, -113.4938),
      city("Winnipeg", 49.8951, -97.1384),
      city("Halifax", 44.6488, -63.5752),
    ],
  },
  au: {
    code: "au",
    isoCode: "au",
    name: "Australia",
    nameInSentence: "Australia",
    flag: "🇦🇺",
    currency: "AUD $",
    regulator: "CASA (RePL / ReOC)",
    regulatorShort: "CASA",
    insurance: "AUD $10M Public Liability",
    certificationLevels: [
      "RePL (Remote Pilot Licence)",
      "RePL operating under a ReOC",
      "ReOC holder (Chief Remote Pilot)",
      "Operator accreditation (excluded category)",
    ],
    licenseLabel: "CASA ARN / ReOC number",
    licensePlaceholder: "e.g. ARN 1234567 or ReOC 1234",
    postalCodeLabel: "Postcode",
    postalCodePlaceholder: "e.g. 2000",
    phonePlaceholder: "+61 412 345 678",
    localeRegions: ["AU"],
    compliance: [
      "A CASA Remote Pilot Licence (RePL) for the pilot in command.",
      "A Remote Operator's Certificate (ReOC) for the business, or evidence the job fits the excluded category.",
      "CASA registration for every drone flown for business.",
      "CASA approval for flights within 3 nautical miles of a controlled aerodrome or in restricted airspace.",
      "Public liability insurance of AUD $10M, with a certificate of currency.",
    ],
    cities: [
      city("Sydney", -33.8688, 151.2093),
      city("Melbourne", -37.8136, 144.9631),
      city("Brisbane", -27.4698, 153.0251),
      city("Perth", -31.9523, 115.8613),
      city("Adelaide", -34.9285, 138.6007),
      city("Gold Coast", -28.0167, 153.4),
      city("Canberra", -35.2809, 149.13),
    ],
  },
  ie: {
    code: "ie",
    isoCode: "ie",
    name: "Ireland",
    nameInSentence: "Ireland",
    flag: "🇮🇪",
    currency: "€",
    regulator: "IAA / EASA Certified",
    regulatorShort: "IAA",
    insurance: "EC 785/2004 Commercial Liability",
    certificationLevels: [
      "EASA A1/A3 Proof of Completion",
      "EASA A2 Certificate of Competency",
      "Specific category (STS / Operational Authorisation)",
    ],
    licenseLabel: "IAA UAS Operator registration number",
    licensePlaceholder: "e.g. IRLxxxxxxxxxxxxx",
    postalCodeLabel: "Eircode",
    postalCodePlaceholder: "e.g. D02 X285",
    phonePlaceholder: "+353 85 123 4567",
    localeRegions: ["IE"],
    compliance: [
      "An IAA UAS Operator registration number displayed on the aircraft.",
      "An EASA remote pilot certificate that fits the job: A1/A3 at minimum, A2 for flights closer to people.",
      "An IAA Operational Authorisation or declaration for Specific category work.",
      "Commercial liability insurance that meets EC 785/2004.",
      "A check of UAS geographical zones and any permission needed near aerodromes.",
    ],
    cities: [
      city("Dublin", 53.3498, -6.2603),
      city("Cork", 51.8985, -8.4756),
      city("Galway", 53.2707, -9.0568),
      city("Limerick", 52.6638, -8.6267),
      city("Waterford", 52.2593, -7.1101),
    ],
  },
  ae: {
    code: "ae",
    isoCode: "ae",
    name: "United Arab Emirates",
    nameInSentence: "the United Arab Emirates",
    flag: "🇦🇪",
    currency: "AED ",
    regulator: "GCAA / DCAA Commercial Permit",
    regulatorShort: "GCAA",
    insurance: "UAE Commercial UAV Liability",
    certificationLevels: [
      "GCAA Commercial UAS Operator",
      "DCAA Commercial Permit (Dubai)",
      "GCAA + DCAA approved operator",
    ],
    licenseLabel: "GCAA / DCAA permit or registration number",
    licensePlaceholder: "e.g. GCAA UAS registration or DCAA permit no.",
    postalCodeLabel: "Area or P.O. Box",
    postalCodePlaceholder: "e.g. Business Bay",
    phonePlaceholder: "+971 50 123 4567",
    localeRegions: ["AE"],
    compliance: [
      "GCAA registration and commercial operator approval for the company and the aircraft.",
      "A DCAA permit and No Objection Certificate for any flight in Dubai.",
      "Flight approval for the specific site and date, including any aerial filming permit.",
      "UAE commercial UAV liability insurance, with a certificate naming the operator.",
      "Confirmation that the site sits outside no-fly zones or that an exemption is in place.",
    ],
    cities: [
      city("Dubai", 25.2048, 55.2708),
      city("Abu Dhabi", 24.4539, 54.3773),
      city("Sharjah", 25.3463, 55.4209),
      city("Ras Al Khaimah", 25.8007, 55.9762),
    ],
  },
  za: {
    code: "za",
    isoCode: "za",
    name: "South Africa",
    nameInSentence: "South Africa",
    flag: "🇿🇦",
    currency: "R",
    regulator: "SACAA (RPL / ROC)",
    regulatorShort: "SACAA",
    insurance: "SACAA Commercial Liability",
    certificationLevels: [
      "RPL (Remote Pilot Licence)",
      "RPL operating under an ROC",
      "ROC holder",
    ],
    licenseLabel: "SACAA RPL / ROC number",
    licensePlaceholder: "e.g. RPL 0000 or ROC G0000D",
    postalCodeLabel: "Postal code",
    postalCodePlaceholder: "e.g. 2196",
    phonePlaceholder: "+27 82 123 4567",
    localeRegions: ["ZA"],
    compliance: [
      "A SACAA Remote Pilot Licence (RPL) for the pilot in command.",
      "An RPAS Operator Certificate (ROC), or proof the pilot flies under an ROC holder, for any commercial work.",
      "A SACAA RPAS Letter of Approval and registration for each aircraft.",
      "Commercial third-party liability insurance as required under Part 101.",
      "Approval for controlled airspace and for flights near people, roads or buildings.",
    ],
    cities: [
      city("Johannesburg", -26.2041, 28.0473),
      city("Cape Town", -33.9249, 18.4241),
      city("Durban", -29.8587, 31.0218),
      city("Pretoria", -25.7479, 28.2293),
      city("Gqeberha", -33.9608, 25.6022),
    ],
  },
  de: {
    code: "de",
    isoCode: "de",
    name: "Germany",
    nameInSentence: "Germany",
    flag: "🇩🇪",
    currency: "€",
    regulator: "LBA / EASA (A2 / STS)",
    regulatorShort: "LBA",
    insurance: "EU Mandatory Drone Liability",
    certificationLevels: [
      "EU Competency Certificate A1/A3",
      "EU Remote Pilot Certificate A2",
      "STS-01 / STS-02 Certificate",
      "Specific category Operational Authorisation",
    ],
    licenseLabel: "LBA operator registration number (e-ID)",
    licensePlaceholder: "e.g. DEUxxxxxxxxxxxxx",
    postalCodeLabel: "Postleitzahl (PLZ)",
    postalCodePlaceholder: "e.g. 10115",
    phonePlaceholder: "+49 151 23456789",
    localeRegions: ["DE"],
    compliance: [
      "An LBA operator registration number (e-ID) displayed on the aircraft.",
      "An EU remote pilot certificate that fits the job: A1/A3 at minimum, A2 or STS for flights closer to people.",
      "An operational authorisation from the state aviation authority for Specific category work.",
      "Drone liability insurance, which is mandatory for every drone flight in Germany.",
      "A check of geographical zones, including residential areas, federal roads, railways and nature reserves.",
    ],
    cities: [
      city("Berlin", 52.52, 13.405),
      city("Munich", 48.1351, 11.582),
      city("Hamburg", 53.5511, 9.9937),
      city("Frankfurt", 50.1109, 8.6821),
      city("Cologne", 50.9375, 6.9603),
      city("Stuttgart", 48.7758, 9.1829),
      city("Dusseldorf", 51.2277, 6.7735),
    ],
  },
  ng: {
    code: "ng",
    isoCode: "ng",
    name: "Nigeria",
    nameInSentence: "Nigeria",
    flag: "🇳🇬",
    currency: "₦",
    regulator: "NCAA RPAS Certification",
    regulatorShort: "NCAA",
    insurance: "Commercial UAV & Third-Party Cover",
    certificationLevels: [
      "NCAA RPAS Remote Pilot Licence",
      "NCAA ROC holder",
      "Pilot operating under an NCAA ROC",
    ],
    licenseLabel: "NCAA RPAS certificate / ROC number",
    licensePlaceholder: "e.g. NCAA/RPAS/XXXX",
    postalCodeLabel: "Area or postal code",
    postalCodePlaceholder: "e.g. Ikeja or 100271",
    phonePlaceholder: "+234 803 123 4567",
    localeRegions: ["NG"],
    compliance: [
      "NCAA RPAS certification for the operator, and a licensed remote pilot in command.",
      "Registration of the aircraft with the NCAA.",
      "Security clearance from the Office of the National Security Adviser where it applies to the operation.",
      "Commercial UAV insurance that includes third-party cover.",
      "Site permission from the property owner and any local authority approvals for the flight area.",
    ],
    cities: [
      city("Lagos", 6.5244, 3.3792),
      city("Abuja", 9.0765, 7.3986),
      city("Port Harcourt", 4.8156, 7.0498),
      city("Ibadan", 7.3775, 3.947),
      city("Kano", 12.0022, 8.592),
    ],
  },
  us: {
    code: "us",
    isoCode: "us",
    name: "United States",
    nameInSentence: "the United States",
    flag: "🇺🇸",
    currency: "$",
    regulator: "FAA (Part 107)",
    regulatorShort: "FAA",
    insurance: "Aviation liability insurance (client contracts often ask for $1M)",
    certificationLevels: [
      "FAA Remote Pilot Certificate (Part 107)",
      "Part 107 + waiver (night, over people or BVLOS)",
      "Part 107 + Part 137 (agricultural spraying)",
    ],
    licenseLabel: "FAA Remote Pilot Certificate number",
    licensePlaceholder: "e.g. 4321987",
    postalCodeLabel: "ZIP code",
    postalCodePlaceholder: "e.g. 33904",
    phonePlaceholder: "+1 512 555 0123",
    localeRegions: ["US"],
    compliance: [
      "An FAA Remote Pilot Certificate (Part 107) for the pilot in command, with recurrent training done in the last 24 months.",
      "FAA registration ($5, three years) with the number marked on the drone, and broadcast Remote ID.",
      "LAANC or FAA DroneZone authorisation for any flight in controlled airspace.",
      "A Part 107 waiver for work the basic rules do not allow, such as some flights over people or beyond visual line of sight.",
      "Liability insurance. The FAA does not require it, but most commercial clients ask for a certificate, often for $1M.",
    ],
    cities: [
      city("New York", 40.7128, -74.006),
      city("Los Angeles", 34.0522, -118.2437),
      city("Chicago", 41.8781, -87.6298),
      city("Houston", 29.7604, -95.3698),
      city("Dallas", 32.7767, -96.797),
      city("Atlanta", 33.749, -84.388),
      city("Miami", 25.7617, -80.1918),
      city("Phoenix", 33.4484, -112.074),
      city("Denver", 39.7392, -104.9903),
      city("Seattle", 47.6062, -122.3321),
      city("San Jose", 37.3382, -121.8863),
      city("Cincinnati", 39.1031, -84.512),
      city("Milwaukee", 43.0389, -87.9065),
      city("Fort Myers", 26.6406, -81.8723),
    ],
  },
};

export const MARKET_CODES = Object.keys(MARKETS) as MarketCode[];
export const MARKET_LIST: Market[] = MARKET_CODES.map((code) => MARKETS[code]);
export const DEFAULT_MARKET: MarketCode = "uk";

export function isMarketCode(value: unknown): value is MarketCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MARKETS, value);
}

export function getMarket(code: string | undefined | null): Market | undefined {
  return isMarketCode(code) ? MARKETS[code] : undefined;
}

export function getCity(market: Market, slug: string | undefined | null): City | undefined {
  if (!slug) return undefined;
  return allPlaces(market).find((c) => c.slug === slug);
}

export function findCityByName(market: Market, name: string | undefined | null): City | undefined {
  if (!name) return undefined;
  const needle = name.trim().toLowerCase();
  return market.cities.find((c) => c.name.toLowerCase() === needle || c.slug === needle);
}

function roughDistance(a: City, b: City): number {
  const dLat = a.latitude - b.latitude;
  const dLng = (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  return dLat * dLat + dLng * dLng;
}

/** Other cities in the same market, nearest first. */
/** Dispatch hub cities plus the search-only towns, for landing pages. */
export function allPlaces(market: Market): City[] {
  return [...market.cities, ...TOWNS[market.code]];
}

export function getNearbyCities(market: Market, current: City, limit = 6): City[] {
  return allPlaces(market)
    .filter((c) => c.slug !== current.slug)
    .sort((a, b) => roughDistance(current, a) - roughDistance(current, b))
    .slice(0, limit);
}

export function totalCityCount(): number {
  return MARKET_LIST.reduce((sum, m) => sum + m.cities.length, 0);
}

/** The sales tax pilots may add to a quote, named as people there know it (Manus 45). */
export const SALES_TAX: Record<MarketCode, string> = {
  uk: "VAT (20%)",
  ie: "VAT (23%)",
  de: "VAT (MwSt, 19%)",
  ca: "GST/HST",
  au: "GST (10%)",
  ae: "VAT (5%)",
  za: "VAT (15%)",
  ng: "VAT (7.5%)",
  us: "Sales tax (set by each state)",
};
