import type { MarketCode } from "./markets";

/**
 * Plain-language drone rules per launch market, for the drone laws guides.
 * Keep it to facts a client or pilot can check on the regulator's site, and
 * update `REGULATIONS_REVIEWED` whenever this file is checked.
 */
export const REGULATIONS_REVIEWED = "November 2026";

export interface CountryRules {
  authority: string;
  authorityUrl: string;
  /** Usual height limit for routine flights, if the country sets a simple one. */
  maxHeight?: string;
  /** Who needs to register, in one sentence. */
  registration: string;
  /** What a pilot needs to fly for money, in one sentence. */
  commercial: string;
  /** Insurance position, in one sentence. */
  insurance: string;
}

export const COUNTRY_RULES: Record<MarketCode, CountryRules> = {
  uk: {
    authority: "UK Civil Aviation Authority (CAA)",
    authorityUrl: "https://www.caa.co.uk/drones/",
    maxHeight: "120 m (400 ft) above the surface",
    registration:
      "Drones weighing 100 g or more with a camera need a CAA Operator ID, and the remote pilot needs a Flyer ID.",
    commercial:
      "Paid work is allowed in the Open category, but most survey and inspection jobs near people and buildings need an A2 CofC or a GVC with an Operational Authorisation.",
    insurance:
      "Anyone flying for money must hold liability insurance that meets EC 785/2004.",
  },
  ca: {
    authority: "Transport Canada",
    authorityUrl: "https://tc.canada.ca/en/aviation/drone-safety",
    maxHeight: "122 m (400 ft) above ground level",
    registration: "Every drone from 250 g up to 25 kg must be registered with Transport Canada and marked with its number.",
    commercial:
      "A Basic or Advanced Operations Pilot Certificate is needed. Advanced is required for controlled airspace and for flying near or over people.",
    insurance:
      "Insurance is not set by a single rule for every flight, but clients should expect at least $1M aviation liability cover from a commercial pilot.",
  },
  au: {
    authority: "Civil Aviation Safety Authority (CASA)",
    authorityUrl: "https://www.casa.gov.au/drones",
    maxHeight: "120 m (400 ft) above ground level",
    registration: "Drones flown for business or as part of a job must be registered with CASA.",
    commercial:
      "Most commercial work needs a Remote Pilot Licence (RePL) and a Remote Operator's Certificate (ReOC). Some small-drone work fits the excluded category with operator accreditation.",
    insurance:
      "Public liability insurance is expected for commercial work. AUD $10M is the common standard.",
  },
  ie: {
    authority: "Irish Aviation Authority (IAA)",
    authorityUrl: "https://www.iaa.ie/general-aviation/drones",
    maxHeight: "120 m (400 ft) above the surface",
    registration: "Operators of drones weighing 250 g or more, or with a camera, must register with the IAA.",
    commercial:
      "Ireland follows the EU drone rules. A1/A3 training is the minimum, an A2 certificate is needed for flying closer to people, and Specific category work needs an IAA authorisation or declaration.",
    insurance: "Commercial operators must hold liability insurance that meets EC 785/2004.",
  },
  ae: {
    authority: "General Civil Aviation Authority (GCAA), with the Dubai Civil Aviation Authority (DCAA) in Dubai",
    authorityUrl: "https://www.gcaa.gov.ae",
    registration: "Commercial drones and their operators must be registered and approved by the GCAA, and by the DCAA for Dubai.",
    commercial:
      "Commercial flights need operator approval plus a permit for the specific site and date. Aerial filming can need its own permit.",
    insurance: "Commercial UAV liability insurance is required as part of operator approval.",
  },
  za: {
    authority: "South African Civil Aviation Authority (SACAA)",
    authorityUrl: "https://www.caa.co.za",
    maxHeight: "120 m (400 ft) above ground level",
    registration: "Each aircraft used commercially needs SACAA registration and an RPAS Letter of Approval.",
    commercial:
      "The pilot needs a Remote Pilot Licence (RPL), and commercial work must run under an RPAS Operator Certificate (ROC).",
    insurance: "Commercial operators must carry third-party liability insurance under Part 101.",
  },
  de: {
    authority: "Luftfahrt-Bundesamt (LBA)",
    authorityUrl: "https://www.lba.de",
    maxHeight: "120 m (400 ft) above the surface",
    registration: "Operators of drones weighing 250 g or more, or with a camera, must register with the LBA and display their e-ID.",
    commercial:
      "Germany follows the EU drone rules. A1/A3 is the minimum, A2 or an STS certificate is needed closer to people, and Specific category work needs an authorisation.",
    insurance: "Liability insurance is mandatory for every drone flight in Germany, private or commercial.",
  },
  ng: {
    authority: "Nigerian Civil Aviation Authority (NCAA)",
    authorityUrl: "https://ncaa.gov.ng",
    registration: "Drones must be registered with the NCAA.",
    commercial:
      "Commercial operators need NCAA RPAS certification and a licensed remote pilot. Some operations also need security clearance from the Office of the National Security Adviser.",
    insurance: "Commercial UAV insurance with third-party cover is required.",
  },
};
