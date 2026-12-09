import type { Guide } from "./guides";
import { MARKETS, type MarketCode } from "./markets";
import { COUNTRY_RULES } from "./regulations";
import { formatPriceRange, type ServiceSlug } from "./services";
import { COUNTRY_BUSINESS_GUIDE_SLUGS } from "./business-guide-slugs";

/**
 * One "start a drone business" guide per launch market (Nigeria has its own
 * hand-written ₦3M guide in guides-business.ts). Job prices come from the
 * site's rate cards and licence steps from regulations.ts, so they stay in
 * step with the country pages. Kit prices are approximate retail and are
 * labelled that way. Never promise income.
 */

interface CountryPitch {
  /** Budget headline, in local money. */
  budget: string;
  /** Businesses people usually weigh up at that budget. */
  alternatives: string;
  drone: string;
  accessories: string;
  paperwork: string;
  marketing: string;
  /** One line on what local conditions mean for the work. */
  conditions: string;
  /** Who buys drone work there, in local terms. */
  buyers: string;
  /** Extra honest note specific to the country, if any. */
  note?: string;
  /** Example month: a job type, how many, and the rough price used. */
  example: { jobs: number; service: string; price: string; total: string };
}

const PITCHES: Record<Exclude<MarketCode, "ng">, CountryPitch> = {
  uk: {
    budget: "£3,000",
    alternatives: "a coffee van, a cleaning round or a market stall",
    drone: "about £900 to £1,700 for a camera drone with spare batteries, such as a DJI Mini 4 Pro or Air 3S kit (approximate retail prices)",
    accessories: "about £150 to £300 for memory cards, ND filters, a hard case, a landing pad and a car charger",
    paperwork: "about £300 to £700 in the first year: the Operator ID is £12.34, the Flyer ID test is free, an A2 CofC course commonly costs £100 to £300, and drone liability insurance is often a few hundred pounds a year",
    marketing: "about £100 to £300 for a simple website, business cards and travel to sample shoots",
    conditions: "Wind and rain cancel some flying days, especially in winter, so build weather days into every booking.",
    buyers: "roofers, surveyors, estate agents, solar installers, builders and loss adjusters",
    example: { jobs: 4, service: "roof inspections", price: "£250", total: "£1,000" },
  },
  ca: {
    budget: "C$5,000",
    alternatives: "a landscaping, snow-removal or pressure-washing business",
    drone: "about C$1,400 to C$2,500 for a camera drone with spare batteries (approximate retail prices)",
    accessories: "about C$250 to C$500 for cards, filters, a case and cold-weather battery warmers",
    paperwork: "about C$500 to C$1,200 in the first year: registration is $10, each online exam is about $10, an Advanced flight review is priced by the flight school, and liability insurance is the biggest cost",
    marketing: "about C$150 to C$400 for a simple website and travel to sample shoots",
    conditions: "Cold weather drains batteries fast and winter shortens flying days, so many pilots do most survey work from spring to autumn.",
    buyers: "roofers, real estate agents, builders, solar installers, farms and insurance adjusters",
    example: { jobs: 4, service: "aerial photography shoots", price: "C$400", total: "C$1,600" },
  },
  au: {
    budget: "A$5,000",
    alternatives: "a mobile car-detailing, lawn-mowing or cleaning business",
    drone: "about A$1,700 to A$2,900 for a camera drone with spare batteries (approximate retail prices)",
    accessories: "about A$250 to A$500 for cards, filters, a case and a landing pad",
    paperwork: "operator accreditation is free, registration is free for drones of 500 g or less and A$40 a year above that, and public liability insurance (A$10M is the usual level) is the main cost",
    marketing: "about A$150 to A$400 for a simple website and travel to sample shoots",
    conditions: "Heat and strong wind ground some days, so fly early in the morning in summer.",
    buyers: "real estate agents, roofers, builders, solar installers, mines and farms",
    note: "Australia has one of the easiest starts in the world: with free accreditation you can fly a drone up to 2 kg for money, with no licence, as long as you stay inside the standard operating conditions.",
    example: { jobs: 4, service: "real estate shoots", price: "A$350", total: "A$1,400" },
  },
  ie: {
    budget: "€3,500",
    alternatives: "a coffee cart, a gardening service or a cleaning round",
    drone: "about €1,000 to €1,700 for a camera drone with spare batteries (approximate retail prices)",
    accessories: "about €150 to €300 for cards, filters, a hard case and a landing pad",
    paperwork: "operator registration is about €30 for two years, the IAA's A1/A3 course and test are free, and liability insurance is the main yearly cost",
    marketing: "about €100 to €300 for a simple website and travel to sample shoots",
    conditions: "Rain and wind cancel some flying days, so agree weather days with every client up front.",
    buyers: "estate agents, roofers, builders, farms, solar installers and event planners",
    note: "Your EU drone certificates work across the whole EU, so you can take jobs in other EU countries too.",
    example: { jobs: 4, service: "aerial photography shoots", price: "€250", total: "€1,000" },
  },
  de: {
    budget: "€3,500",
    alternatives: "a food stand, a cleaning service or an online shop",
    drone: "about €1,000 to €1,700 for a camera drone with spare batteries (approximate retail prices)",
    accessories: "about €150 to €300 for cards, filters, a hard case and a landing pad",
    paperwork: "LBA registration is €20, the A1/A3 certificate €25 and the A2 certificate €30 plus the test centre's fee. Drone liability insurance is required by law for every flight",
    marketing: "about €100 to €300 for a simple website and travel to sample shoots",
    conditions: "Germany has many geo-zones (homes, industrial sites, some roads), so check the dipul map and plan permissions before you quote.",
    buyers: "roofers, solar installers, builders, estate agents, wind farms and surveyors",
    note: "Your EU drone certificates work across the whole EU, so you can take jobs in other EU countries too.",
    example: { jobs: 4, service: "roof inspections", price: "€300", total: "€1,200" },
  },
  za: {
    budget: "R60,000",
    alternatives: "a car wash, a food business or a spaza shop",
    drone: "about R20,000 to R36,000 for a camera drone with spare batteries (approximate retail prices)",
    accessories: "about R3,000 to R6,000 for cards, filters, a case and a power bank or inverter for load-shedding",
    paperwork: "Remote Pilot Licence training at an approved school is the biggest cost. On top of that the SACAA charges R1,068 for the licence and R922 to register each drone, plus your medical and insurance",
    marketing: "about R1,500 to R4,000 for a simple website and travel to sample shoots",
    conditions: "Most of the country has good flying weather, but strong wind on the coasts grounds some days.",
    buyers: "estate agents, builders, mines, farms, solar installers and security companies",
    note: "Getting your own operator certificate can take many months, so most new pilots start by flying for a company that already holds one.",
    example: { jobs: 4, service: "aerial photography shoots", price: "R3,500", total: "R14,000" },
  },
  ae: {
    budget: "AED 15,000",
    alternatives: "a car-wash, catering or cleaning business",
    drone: "about AED 4,000 to AED 6,800 for a camera drone with spare batteries (approximate retail prices)",
    accessories: "about AED 600 to AED 1,200 for cards, filters, a case and extra batteries for the heat",
    paperwork: "training at a GCAA-accredited centre, drone and pilot registration, and insurance. Running your own company also needs a trade licence and GCAA operator authorisation",
    marketing: "about AED 500 to AED 1,500 for a simple website and sample shoots",
    conditions: "Summer heat shortens battery life and flying windows, so most work happens early in the day.",
    buyers: "property developers, hotels, event planners, construction firms and media companies",
    note: "In the UAE, individuals cannot fly drones for money. The realistic path is to train, then fly for a licensed drone company, and later set up your own licensed company.",
    example: { jobs: 4, service: "aerial photography shoots", price: "AED 1,800", total: "AED 7,200" },
  },
  us: {
    budget: "$4,000",
    alternatives: "a pressure-washing, lawn-care or mobile detailing business",
    drone: "about $1,100 to $2,000 for a camera drone with spare batteries (approximate retail prices; US rules on which foreign-made drone models can be sold have been changing, so check before you buy)",
    accessories: "about $150 to $350 for memory cards, ND filters, a hard case, a landing pad and a car charger",
    paperwork: "about $700 to $1,500 in the first year: the Part 107 knowledge test is about $175, registration is $5 per drone, recurrent training is free, and liability insurance is usually the biggest cost",
    marketing: "about $150 to $400 for a simple website, business cards and travel to sample shoots",
    conditions: "Weather varies hugely by state: hurricane season in the south-east, winter in the north and heat in the south-west all shape when you can fly.",
    buyers: "real estate agents, roofers, home inspectors, builders, solar installers and insurance adjusters",
    example: { jobs: 4, service: "real estate shoots", price: "$300", total: "$1,200" },
  },
};

const PRICE_SERVICES: { slug: ServiceSlug; label: string }[] = [
  { slug: "aerial-photography", label: "Aerial photography and video" },
  { slug: "wedding-event-filming", label: "Wedding and event filming" },
  { slug: "roof-inspection", label: "Roof inspections" },
  { slug: "construction-progress", label: "Construction progress visits" },
  { slug: "agricultural-survey", label: "Farm mapping and crop surveys" },
];


function countryGuide(code: Exclude<MarketCode, "ng">): Guide {
  const pitch = PITCHES[code];
  const market = MARKETS[code];
  const rules = COUNTRY_RULES[code];
  const where = market.nameInSentence;
  const shortName = code === "uk" ? "the UK" : code === "ae" ? "the UAE" : code === "us" ? "the US" : market.name;

  return {
    slug: COUNTRY_BUSINESS_GUIDE_SLUGS[code],
    title: `How to Start a Drone Business in ${shortName} with ${pitch.budget} (2026 Blueprint)`,
    heading: `Start a drone business in ${shortName} with ${pitch.budget}`,
    description: `Thinking of ${pitch.alternatives}? Here is an honest look at starting a drone business in ${shortName} instead: what ${pitch.budget} buys, what clients pay, the licence steps and a 90-day plan.`,
    audience: "pilots",
    published: "2026-11-29",
    sections: [
      {
        heading: "Before you start that other business",
        paragraphs: [
          `With about ${pitch.budget}, most people in ${shortName} weigh up ${pitch.alternatives}. Those are solid businesses, but they come with stock, vans, rent or long hours chasing one-off customers.`,
          `A drone business is mostly one purchase: the drone. There is no shop and no stock, and your customers are businesses that book again and again: ${pitch.buyers}.`,
          "It is not a get-rich-quick idea. It needs a licence, practice and selling, like any real business. This guide lays out what it actually takes.",
        ],
      },
      {
        heading: `What clients pay for drone work in ${shortName}`,
        paragraphs: [`Typical quotes on our ${market.name} rate card, per job and before your costs. They are typical prices, not guaranteed earnings:`],
        bullets: PRICE_SERVICES.map((s) => `${s.label}: about ${formatPriceRange(s.slug, code)}.`),
      },
      {
        heading: `What ${pitch.budget} buys`,
        paragraphs: [],
        bullets: [
          `The drone: ${pitch.drone}.`,
          `Accessories: ${pitch.accessories}.`,
          `Licence, registration and insurance: ${pitch.paperwork}.`,
          `Marketing and your first portfolio: ${pitch.marketing}.`,
          "Keep whatever is left as a cushion for repairs and slow months.",
        ],
      },
      {
        heading: "The honest numbers",
        paragraphs: [
          `A worked example, not a promise: ${pitch.example.jobs} ${pitch.example.service} a month at around ${pitch.example.price} each would bring in about ${pitch.example.total} before travel, insurance and wear on your kit. Some months will be busier and some quieter. The pilots who do best win repeat clients.`,
          pitch.conditions,
        ],
      },
      {
        heading: `How to get licensed in ${shortName}`,
        paragraphs: [
          ...(pitch.note ? [pitch.note] : []),
          `${rules.certification.time} ${rules.certification.costs}`,
        ],
        bullets: rules.certification.steps.map((step, i) => `${i + 1}. ${step.title}: ${step.detail}`),
      },
      {
        heading: "Your 90-day plan",
        paragraphs: [],
        bullets: [
          "Week 1: Pick your first niche. Property, events and roofs are the easiest to start with.",
          `Weeks 1 to 2: Buy your drone and start your ${market.regulatorShort} registration.`,
          "Weeks 2 to 6: Get the licence your work needs and practise every day in legal, open areas.",
          "Weeks 4 to 8: Shoot five to ten sample jobs for free so you have a portfolio to show.",
          `Weeks 6 to 12: List your services on Hire a Drone and visit or message 20 local ${pitch.buyers.split(",")[0]} and similar businesses.`,
          "Month 3 onwards: Ask happy clients for repeat bookings and referrals, and add a second service.",
        ],
      },
      {
        heading: "You do not have to do this alone",
        paragraphs: [
          `Hire a Drone connects pilots with clients across ${where}. Start as a trainee: we show you every licence step for ${shortName}. When you are licensed, list your services free and get job briefs from clients inside your travel radius.`,
        ],
      },
    ],
    faqs: [
      {
        question: `Can I start a drone business in ${shortName} with ${pitch.budget}?`,
        answer: `Yes. Budget ${pitch.drone}, then add accessories, licensing and insurance. Specialist thermal, LiDAR or spraying drones cost far more, so most pilots add them later.`,
      },
      {
        question: `Do I need a licence to fly a drone for money in ${shortName}?`,
        answer: rules.commercial,
      },
      {
        question: "How fast can I start earning?",
        answer: rules.certification.time,
      },
      {
        question: `Can I use a drone licence from another country in ${shortName}?`,
        answer: rules.foreignPilots.join(" "),
      },
    ],
    related: [
      { href: `/${code}/drone-regulations#get-certified`, label: `${market.name} drone licence, step by step` },
      { href: `/${code}/drone-service-prices`, label: `Drone service prices in ${shortName}` },
      { href: `/${code}/drone-pilot-jobs`, label: `Drone pilot jobs in ${shortName}` },
      { href: "/guides/how-to-start-a-drone-business", label: "How to start a drone business anywhere in the world" },
      { href: `/join?country=${code}`, label: "Join Hire a Drone (trainees welcome)" },
    ],
  };
}

export const COUNTRY_BUSINESS_GUIDES: Guide[] = (
  Object.keys(PITCHES) as Exclude<MarketCode, "ng">[]
).map(countryGuide);
