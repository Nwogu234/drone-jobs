import { BUSINESS_GUIDES } from "./guides-business";
import { COUNTRY_BUSINESS_GUIDES } from "./guides-country-business";

/**
 * Long-form guides that answer the questions people type into search.
 * Each section is plain paragraphs plus an optional bullet list. Links in the
 * `related` list are internal paths.
 */
export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface Guide {
  slug: string;
  title: string;
  /** Shorter heading used for the H1 and cards. */
  heading: string;
  description: string;
  audience: "clients" | "pilots";
  published: string;
  updated?: string;
  sections: GuideSection[];
  faqs: { question: string; answer: string }[];
  related: { href: string; label: string }[];
}

export const GUIDES: Guide[] = [
  {
    slug: "how-much-does-a-drone-survey-cost",
    title: "How Much Does a Drone Survey Cost? Prices by Job Type (2026)",
    heading: "How much does a drone survey cost?",
    description:
      "Typical prices for drone roof inspections, thermal and solar surveys, construction mapping, aerial photography and LiDAR, and what makes a quote go up or down.",
    audience: "clients",
    published: "2026-11-28",
    sections: [
      {
        heading: "The short answer",
        paragraphs: [
          "In the UK, a single-site drone roof inspection usually costs £180 to £450, aerial photography £150 to £500, a thermal or solar survey £350 to £950, construction monitoring £300 to £850 a visit, and a LiDAR topographic survey £900 to £2,800. Prices in other countries follow the same pattern in local currency, and each country has its own rate card on this site.",
          "The job type sets the starting point. The size of the site, the outputs you need and the airspace around it decide where in the range your quote lands.",
        ],
      },
      {
        heading: "What drives the price",
        paragraphs: [
          "Drone pilots price by time on site, time processing data, and risk. A house roof might take 30 minutes to fly and an hour to edit. A 20-hectare LiDAR survey can take a day on site and several days of processing.",
        ],
        bullets: [
          "Site size: more area means more flight time, more batteries and more processing.",
          "Outputs: photos are quickest; reports, maps, 3D models and CAD drawings take longer.",
          "Accuracy: ground control points or RTK equipment add time but give measured results.",
          "Airspace: sites near airports, in city centres or near crowds need permissions and planning.",
          "Travel: rural sites far from the pilot's base add travel time.",
          "Timing: same-day jobs, weekend work and narrow weather windows cost more.",
        ],
      },
      {
        heading: "Drone survey vs the traditional way",
        paragraphs: [
          "For roofs, the comparison is usually scaffolding or a cherry picker, which can cost several times more and take days to arrange. For land surveys, a drone covers in hours what a ground team covers in days, though a ground surveyor may still be needed for boundaries and fine detail. For solar farms, a thermal drone checks thousands of panels in the time it takes to walk a few rows.",
        ],
      },
      {
        heading: "How to get a fair price",
        paragraphs: [
          "Send the same brief to three pilots and compare like with like: the outputs, the turnaround and the paperwork each one includes. The cheapest quote is not always the best if it leaves out the report, the insurance certificate or the permissions your site needs.",
        ],
        bullets: [
          "Give the full site address and a rough size.",
          "Say what you need at the end: photos, a report, a map or a model.",
          "Mention deadlines and any access limits.",
          "Ask each pilot for their licence and insurance details with the quote.",
        ],
      },
    ],
    faqs: [
      {
        question: "Is a drone survey cheaper than scaffolding?",
        answer:
          "For inspection work, nearly always. A drone roof survey is done in one visit with no structure to put up, so it typically costs a fraction of a scaffold hire.",
      },
      {
        question: "Do drone survey prices include VAT?",
        answer: "Guide prices on this site exclude local taxes. Your pilot will say in the quote if VAT or GST applies.",
      },
      {
        question: "Why is LiDAR so much more expensive?",
        answer:
          "LiDAR sensors cost far more than cameras, the survey needs ground control for accuracy, and processing a point cloud into terrain models takes days of specialist work.",
      },
    ],
    related: [
      { href: "/uk/drone-service-prices", label: "UK drone service prices" },
      { href: "/guides/how-to-hire-a-drone-pilot", label: "How to hire a drone pilot" },
      { href: "/services", label: "All drone services" },
    ],
  },
  {
    slug: "how-to-hire-a-drone-pilot",
    title: "How to Hire a Drone Pilot: A Checklist for Businesses",
    heading: "How to hire a drone pilot",
    description:
      "A step-by-step checklist for hiring a commercial drone pilot: the licence and insurance to ask for, what to put in your brief, and the red flags to avoid.",
    audience: "clients",
    published: "2026-11-28",
    sections: [
      {
        heading: "1. Be clear on the job",
        paragraphs: [
          "Start with what you need at the end, not the flight. A roofer needs close-up photos of defects. An insurer needs a dated report. A developer needs a measured map. Saying this up front lets pilots quote the right equipment and time.",
        ],
      },
      {
        heading: "2. Check the licence",
        paragraphs: [
          "Every country regulates paid drone work. In the UK that is the CAA, in Canada Transport Canada, in Australia CASA, in Ireland the IAA, in Germany the LBA, in South Africa the SACAA, in the UAE the GCAA and DCAA, and in Nigeria the NCAA. Ask for the pilot's licence or registration number and check it fits the job, especially for flights near people or buildings.",
        ],
      },
      {
        heading: "3. Ask for insurance",
        paragraphs: [
          "Commercial pilots should hold liability insurance for drone work. Ask for a current certificate that names the operator. If the flight is over your property or near the public, this protects you as well as them.",
        ],
      },
      {
        heading: "4. Confirm permissions",
        paragraphs: [
          "Sites near airports, in restricted zones or in busy city centres often need permission before the flight. A professional pilot checks this as part of the quote and tells you if it adds time.",
        ],
      },
      {
        heading: "5. Agree the outputs in writing",
        paragraphs: ["Before you book, get these in writing:"],
        bullets: [
          "What you will receive and in what file formats.",
          "When you will receive it.",
          "Who owns the images and how you can use them.",
          "What happens if the weather stops the flight.",
          "The total price and when it is paid.",
        ],
      },
      {
        heading: "Red flags",
        paragraphs: ["Walk away if a pilot:"],
        bullets: [
          "Cannot give a licence or registration number.",
          "Has no insurance certificate, or offers to fly without one.",
          "Says permissions are not needed for a site next to an airport.",
          "Will not say what the deliverables are.",
        ],
      },
    ],
    faqs: [
      {
        question: "How quickly can I hire a drone pilot?",
        answer:
          "Many pilots can fly within a few days. Post a brief on the desk and matched pilots in range are emailed straight away, so most clients hear back the same day.",
      },
      {
        question: "Should I pay a deposit?",
        answer:
          "Some pilots ask for a deposit on large jobs. Agree the payment terms in writing before the flight.",
      },
    ],
    related: [
      { href: "/uk/drone-regulations", label: "Drone laws in the UK" },
      { href: "/guides/how-much-does-a-drone-survey-cost", label: "How much a drone survey costs" },
      { href: "/#quote", label: "Get 3 quotes" },
    ],
  },
  {
    slug: "drone-roof-inspection-vs-scaffolding",
    title: "Drone Roof Inspection vs Scaffolding: Cost, Speed and Safety",
    heading: "Drone roof inspection vs scaffolding",
    description:
      "When a drone roof survey is the better choice, when you still need scaffolding, and how the cost, speed and safety compare.",
    audience: "clients",
    published: "2026-11-28",
    sections: [
      {
        heading: "Why people are switching to drones",
        paragraphs: [
          "Most roof problems are found by looking, not touching. A drone with a good camera gets close enough to see cracked tiles, slipped slates, failed flashing, blocked gutters and moss build-up, all without anyone leaving the ground. It is faster, cheaper and safer for inspection work.",
        ],
      },
      {
        heading: "How they compare",
        paragraphs: [],
        bullets: [
          "Cost: a drone survey is usually a fraction of the cost of scaffold hire for the same inspection.",
          "Speed: a drone visit takes under an hour for most homes; scaffolding takes days to put up and take down.",
          "Safety: no work at height for the inspection, and no structure against your walls.",
          "Records: every photo is dated and geo-tagged, which helps with insurance claims.",
          "Repairs: drones only inspect. If work is needed, roofers still need safe access.",
        ],
      },
      {
        heading: "When you still need scaffolding",
        paragraphs: [
          "Use scaffolding or a cherry picker when the roof needs repairs, when someone must physically test the surface, or when a structural engineer needs hands-on access. A drone survey first is still useful: it shows exactly where the work is, so the scaffold goes only where it is needed.",
        ],
      },
      {
        heading: "Who uses drone roof inspections",
        paragraphs: [],
        bullets: [
          "Homeowners and buyers checking a roof before purchase.",
          "Roofers quoting jobs without climbing.",
          "Insurers and loss adjusters assessing storm damage.",
          "Facilities managers running planned maintenance on commercial roofs.",
          "Housing associations surveying many properties quickly.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can a drone inspect a flat roof?",
        answer:
          "Yes. Drones are well suited to flat roofs, and a thermal camera can show trapped moisture under the membrane.",
      },
      {
        question: "Is a drone roof survey accepted by insurers?",
        answer:
          "Most insurers accept dated, geo-tagged drone photos as evidence. Check with your insurer if they need a specific report format.",
      },
    ],
    related: [
      { href: "/services/roof-inspection", label: "Drone roof inspection" },
      { href: "/uk/london/roof-inspection", label: "Roof inspection in London" },
      { href: "/guides/how-much-does-a-drone-survey-cost", label: "Drone survey prices" },
    ],
  },
  {
    slug: "solar-panel-drone-inspection-guide",
    title: "Solar Panel Drone Inspection: How Thermal Surveys Find Faults",
    heading: "Solar panel drone inspection guide",
    description:
      "How thermal drone surveys find faulty solar panels, when to schedule them, what the report shows and what affects the price.",
    audience: "clients",
    published: "2026-11-28",
    sections: [
      {
        heading: "What a thermal drone sees",
        paragraphs: [
          "A working solar panel heats up evenly in the sun. A faulty cell, a failed bypass diode, a cracked module or a disconnected string runs hotter or cooler than its neighbours. A radiometric thermal camera records the temperature of every pixel, so these faults stand out clearly from the air.",
        ],
      },
      {
        heading: "Common faults found",
        paragraphs: [],
        bullets: [
          "Hot spots from cracked or damaged cells.",
          "Bypass diode failures showing as hot sub-strings.",
          "Whole modules or strings offline.",
          "Soiling, bird droppings and shading.",
          "Potential induced degradation across rows.",
        ],
      },
      {
        heading: "When to inspect",
        paragraphs: [
          "Fly a survey at commissioning to prove the system works as installed, before warranties expire so you can claim for faulty modules, after storms or hail, and once a year as part of maintenance. Surveys need strong, steady sunlight, so pilots plan around the weather.",
        ],
      },
      {
        heading: "What you receive",
        paragraphs: [
          "A good report maps each fault to its exact panel, classifies it by type and severity, and pairs every thermal image with a normal photo. For solar farms, results are often delivered as a map layer you can open in your asset management tools.",
        ],
      },
    ],
    faqs: [
      {
        question: "How long does a solar drone inspection take?",
        answer:
          "A rooftop system takes under an hour on site. A large solar farm can be flown in a day, with the report following within a few working days.",
      },
      {
        question: "Can a drone inspect solar panels on a house?",
        answer: "Yes. Domestic rooftop systems are quick to survey and help prove a warranty claim.",
      },
    ],
    related: [
      { href: "/services/thermal-solar", label: "Thermal and solar surveys" },
      { href: "/au/thermal-solar", label: "Solar drone surveys in Australia" },
      { href: "/guides/how-much-does-a-drone-survey-cost", label: "Drone survey prices" },
    ],
  },
  {
    slug: "how-to-become-a-commercial-drone-pilot",
    title: "How to Become a Commercial Drone Pilot (and Start Earning)",
    heading: "How to become a commercial drone pilot",
    description:
      "The licences, insurance, kit and first steps you need to start earning from drone work, with what each country requires.",
    audience: "pilots",
    published: "2026-11-28",
    sections: [
      {
        heading: "1. Get the right licence",
        paragraphs: [
          "Every country sets its own rules for paid drone work. In the UK you register with the CAA and most commercial jobs need an A2 CofC or a GVC. In Canada you need a Transport Canada Pilot Certificate, Advanced for most city work. In Australia it is a CASA RePL, usually under a ReOC. Ireland and Germany follow the EU rules with A1/A3, A2 and STS certificates. South Africa needs a SACAA RPL and ROC. The UAE needs GCAA and DCAA approval, and Nigeria NCAA certification.",
          "Each country page on this site has a full guide to the rules.",
        ],
      },
      {
        heading: "2. Get insured",
        paragraphs: [
          "Clients will ask for your insurance certificate. Specialist drone insurers offer liability cover by the year, month or day. Check the cover meets your country's rules and the limits big clients expect.",
        ],
      },
      {
        heading: "3. Choose your kit and your niche",
        paragraphs: [
          "A good camera drone covers aerial photography, roof inspections and simple construction progress work. Thermal and LiDAR jobs pay more but need specialist sensors and processing software. Many pilots start with photography and roofs, then add thermal once they have steady work.",
        ],
      },
      {
        heading: "4. Build a portfolio",
        paragraphs: [
          "Fly a few sample jobs: your own roof, a friend's property, a local landmark from legal airspace. Clients want to see the outputs, so show a sample report or map, not just pretty video.",
        ],
      },
      {
        heading: "5. Find paying clients",
        paragraphs: [
          "List your services on a drone job marketplace, tell local roofers, surveyors, estate agents and solar installers what you do, and reply to every brief fast with a clear price. Speed wins most jobs.",
        ],
      },
    ],
    faqs: [
      {
        question: "How long does it take to become a commercial drone pilot?",
        answer:
          "With an online course and exam, many pilots are licensed within a few weeks. More advanced certificates and operator approvals take longer.",
      },
      {
        question: "Can you make a living as a drone pilot?",
        answer:
          "Yes, especially in inspection and survey work, which repeats. Most full-time pilots combine a few service types and build regular clients such as roofers and construction firms.",
      },
    ],
    related: [
      { href: "/uk/drone-pilot-jobs", label: "Drone pilot jobs in the UK" },
      { href: "/guides/how-to-find-drone-pilot-jobs", label: "How to find drone pilot jobs" },
      { href: "/guides/how-to-start-a-drone-business", label: "How to start a drone business" },
      { href: "/join", label: "List your drone services free" },
    ],
  },
  {
    slug: "how-to-find-drone-pilot-jobs",
    title: "How to Find Drone Pilot Jobs: 7 Ways to Get Paid Work",
    heading: "How to find drone pilot jobs",
    description:
      "Seven practical ways licensed drone pilots find paid work, from marketplaces to local trades, and how to win more of the jobs you quote for.",
    audience: "pilots",
    published: "2026-11-28",
    sections: [
      {
        heading: "Where the work is",
        paragraphs: [
          "Most paid drone work is not film and TV. It is everyday inspection and survey jobs for roofers, surveyors, construction firms, solar companies, estate agents and insurers. These clients need drones again and again, which is where steady income comes from.",
        ],
      },
      {
        heading: "Seven ways to find jobs",
        paragraphs: [],
        bullets: [
          "Join a drone job marketplace that sends you briefs inside your travel radius.",
          "Offer roof surveys to local roofers so they can quote without climbing.",
          "Contact solar installers about commissioning and annual thermal checks.",
          "Pitch progress monitoring to construction firms with sites near you.",
          "Offer aerial media to estate agents for high-value and commercial listings.",
          "Reach loss adjusters and insurers for storm damage work.",
          "Keep a simple website and a Google Business Profile so local searches find you.",
        ],
      },
      {
        heading: "How to win more quotes",
        paragraphs: [
          "Reply fast, ideally within the hour. Give one clear price, say exactly what the client will receive and when, and attach your licence and insurance details. A sample report from a similar job often wins the work on its own.",
        ],
      },
    ],
    faqs: [
      {
        question: "Do I need experience to get drone jobs?",
        answer:
          "You need the licence and insurance your country requires. Experience helps you win jobs, so start with simpler work like photography and roof surveys and build a portfolio.",
      },
      {
        question: "Which drone jobs pay the most?",
        answer:
          "LiDAR and thermal surveys usually pay the most per job because they need specialist kit and processing skills. Construction monitoring pays well over time because it repeats.",
      },
    ],
    related: [
      { href: "/uk/drone-pilot-jobs", label: "Drone pilot jobs in the UK" },
      { href: "/ca/drone-pilot-jobs", label: "Drone pilot jobs in Canada" },
      { href: "/au/drone-pilot-jobs", label: "Drone pilot jobs in Australia" },
      { href: "/join", label: "List your drone services free" },
    ],
  },
  ...BUSINESS_GUIDES,
  ...COUNTRY_BUSINESS_GUIDES,
];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
