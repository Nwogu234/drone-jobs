import type { ServiceSlug } from "./services";

/**
 * Extra search content for each service: what moves the price, and the
 * questions buyers actually type. Kept apart from `services.ts` so the
 * service catalogue stays small.
 */
export interface ServiceContent {
  /** One paragraph explaining the service in plain words. */
  explainer: string;
  /** What makes a quote go up or down. */
  priceFactors: string[];
  /** Service-specific questions. `{place}` is replaced with the city or country. */
  faqs: { question: string; answer: string }[];
}

export const SERVICE_CONTENT: Record<ServiceSlug, ServiceContent> = {
  "roof-inspection": {
    explainer:
      "A drone roof inspection replaces ladders, scaffolding and cherry pickers with a short flight. The pilot captures every slope, valley, chimney and gutter in close-up, so a surveyor, roofer or insurer can see the defects without anyone going up. Most houses take under an hour on site. Large commercial and industrial roofs take longer and are often mapped as one stitched image.",
    priceFactors: [
      "Roof size and number of separate buildings",
      "Whether you need photos only or a written defect report",
      "Access and airspace: built-up areas and restricted zones take more planning",
      "Extras such as thermal imaging for leak tracing or a measured roof plan",
    ],
    faqs: [
      {
        question: "Is a drone roof inspection cheaper than scaffolding?",
        answer:
          "Usually, yes. Scaffolding for a simple roof check can cost several times more than a drone flight and takes days to put up and take down. A drone survey is done in one visit and you get the photos the same day or the next.",
      },
      {
        question: "Can a drone find a roof leak in {place}?",
        answer:
          "A standard camera shows the visible causes of most leaks: slipped or cracked tiles, failed flashing, blocked gutters and ponding water. For hidden leaks in flat roofs, ask for a thermal survey, which shows trapped moisture as a temperature difference.",
      },
    ],
  },
  "thermal-solar": {
    explainer:
      "A thermal drone survey uses a radiometric camera that records temperature for every pixel. On solar panels it shows faulty cells, failed bypass diodes and dirty or shaded strings as hot spots. On buildings it shows heat loss, missing insulation and trapped moisture. Surveys are flown in the right conditions, usually strong sunlight for solar and cold, dry weather for buildings.",
    priceFactors: [
      "Number of panels or the size of the solar farm in kWp or MWp",
      "Report detail: a fault map or a full module-by-module classification",
      "Weather windows: thermal work needs the right sun or temperature difference",
      "Travel to rural sites and whether ground crew are needed",
    ],
    faqs: [
      {
        question: "How often should solar panels be inspected with a drone?",
        answer:
          "Most owners and O&M teams fly a thermal survey at commissioning, before a warranty expires, and then once a year. A survey after storms or a drop in output helps find damaged modules quickly.",
      },
      {
        question: "Can a thermal drone survey show heat loss from a house in {place}?",
        answer:
          "Yes. Flown on a cold, dry day, ideally early morning, a thermal survey shows where heat escapes through the roof, walls, windows and junctions. It is a quick way to target insulation work.",
      },
    ],
  },
  "construction-progress": {
    explainer:
      "Construction drone surveys capture the whole site from the same flight path on every visit. The images are stitched into a measured orthomosaic map and a 3D model, so project teams can compare progress week by week, measure stockpiles and earthworks, and share a clear record with clients and investors.",
    priceFactors: [
      "Site area in hectares or acres",
      "Visit frequency: weekly or monthly contracts cost less per visit",
      "Accuracy needed: ground control points add time but give survey-grade results",
      "Outputs: photos and video, a 2D map, a 3D model or volume reports",
    ],
    faqs: [
      {
        question: "How accurate is a drone construction survey?",
        answer:
          "With ground control points or an RTK drone, maps are typically accurate to a few centimetres. Without them, the map is still useful for progress and visuals, but measurements are less precise.",
      },
      {
        question: "How often should a construction site be flown?",
        answer:
          "Weekly or fortnightly during earthworks and structure, and monthly for longer fit-out phases. Regular flights from the same path make progress and volume changes easy to compare.",
      },
    ],
  },
  "aerial-photography": {
    explainer:
      "Aerial photography and video show a property, piece of land or development in context: the plot, access, boundaries and what surrounds it. Estate agents, developers, hotels and venues use the shots for listings, investor packs, planning applications and marketing. Pilots deliver edited stills and 4K video with a licence to use them commercially.",
    priceFactors: [
      "Photos only, video only, or both",
      "Editing: raw clips, colour-graded stills or a finished edit with music",
      "Number of locations and time on site",
      "Time of day, such as golden hour or twilight shoots",
    ],
    faqs: [
      {
        question: "Can I use drone photos of my property for marketing?",
        answer:
          "Yes. Professional pilots include a commercial usage licence. Check the quote says what the licence covers, such as web listings, print brochures and social media.",
      },
      {
        question: "Can a drone film anywhere in {place}?",
        answer:
          "No. Some areas are restricted, such as near airports, prisons and some city centres. A licensed pilot checks the airspace and gets any permission needed before the shoot.",
      },
    ],
  },
  "lidar-topographic": {
    explainer:
      "A drone LiDAR survey fires laser pulses at the ground and records millions of measured points. Because some pulses pass through gaps in trees and crops, it can map the bare earth under vegetation. The result is a point cloud, terrain model and contours that engineers, architects and planners use for design, drainage and earthworks.",
    priceFactors: [
      "Survey area and terrain: dense vegetation and steep ground take longer",
      "Accuracy needed and the number of ground control points",
      "Outputs: raw point cloud, terrain models, contours or CAD drawings",
      "Whether photogrammetry alone is enough for open, bare sites",
    ],
    faqs: [
      {
        question: "What is the difference between LiDAR and photogrammetry?",
        answer:
          "Photogrammetry builds a model from overlapping photos and works well on open, bare ground. LiDAR measures distance with a laser and can see through gaps in vegetation, so it is the better choice for wooded or overgrown sites.",
      },
      {
        question: "How accurate is a drone LiDAR survey?",
        answer:
          "Survey-grade drone LiDAR tied to ground control points is typically accurate to a few centimetres. Ask for an accuracy report with your data.",
      },
    ],
  },
};

export function serviceFaqs(slug: ServiceSlug, place: string) {
  return SERVICE_CONTENT[slug].faqs.map((faq) => ({
    question: faq.question.replace(/\{place\}/g, place),
    answer: faq.answer.replace(/\{place\}/g, place),
  }));
}
