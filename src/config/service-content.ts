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
  "wedding-event-filming": {
    explainer:
      "A drone adds the shots a ground camera cannot get: the venue from above, the guests arriving, the whole celebration in one frame. Pilots check the venue's airspace in advance, agree safe take-off spots and keep the drone away from guests. Many work alongside your photographer or videographer and hand over raw clips for them to edit in.",
    priceFactors: [
      "Hours on site and number of locations",
      "Raw footage only, or an edited highlight film",
      "Venue airspace: sites near airports or in cities need more planning",
      "Travel and evening or weekend timing",
    ],
    faqs: [
      {
        question: "Can a drone fly at my wedding venue in {place}?",
        answer:
          "Usually, yes, with the venue's permission and a check of local airspace. A licensed pilot does this before the day and tells you if any area is off limits.",
      },
      {
        question: "Is drone filming safe around wedding guests?",
        answer:
          "A professional pilot plans the flight to keep safe distances from guests, uses small drones near people where the rules allow, and has insurance in place.",
      },
    ],
  },
  "film-tv-production": {
    explainer:
      "Aerial cinematography uses high-end drones and cinema cameras to capture moving shots for film, TV and adverts. The pilot often works with a separate camera operator, plans each shot with the director, and handles permissions, risk assessments and location checks so the shoot day runs to schedule.",
    priceFactors: [
      "Camera and drone package: prosumer, cinema or heavy-lift",
      "Crew size: pilot only, or pilot plus camera operator",
      "Permissions for city centres, crowds or restricted airspace",
      "Shoot days, travel and standby time",
    ],
    faqs: [
      {
        question: "Do I need permission to film with a drone in {place}?",
        answer:
          "The pilot needs the right licence and any airspace permissions, and you need the landowner's permission for take-off and landing. Some locations also need a filming permit.",
      },
      {
        question: "Can a drone carry a cinema camera?",
        answer:
          "Yes. Heavy-lift drones can carry cinema cameras and lenses. They need more experienced crews and permissions, so book them early.",
      },
    ],
  },
  "gutter-chimney-inspection": {
    explainer:
      "A gutter and chimney inspection is a short drone flight around your roofline that shows blockages, broken brackets, cracked pots and failed flashing in close-up. It is the cheapest way to see what is going on up there before you pay someone to climb a ladder or put up scaffolding.",
    priceFactors: [
      "Size of the house and number of chimneys",
      "Photos only, or a short written summary",
      "Access to a safe take-off spot",
      "Combining it with a full roof inspection",
    ],
    faqs: [
      {
        question: "How much does a drone gutter inspection cost in {place}?",
        answer:
          "Gutter and chimney checks are among the cheapest drone jobs, usually less than a full roof inspection. Post a brief to get exact quotes.",
      },
      {
        question: "Can a drone see inside my gutters?",
        answer:
          "Yes. The drone can fly above the gutter line and look straight down into it, showing leaves, moss and standing water.",
      },
    ],
  },
  "facade-inspection": {
    explainer:
      "A drone facade inspection flies each elevation of a building in close-up passes, capturing every panel, window and joint. Engineers and surveyors use the images to spot cracks, spalling concrete, failed sealant and loose cladding without abseil teams, and the stitched images give a permanent record of the building's condition.",
    priceFactors: [
      "Building height and number of elevations",
      "Image detail needed: overview or close-up defect level",
      "City-centre airspace and permissions",
      "Extras such as thermal imaging or a written defect report",
    ],
    faqs: [
      {
        question: "Can a drone inspect cladding on a tall building?",
        answer:
          "Yes. Drones capture close-up images of cladding panels and fixings at any height, which engineers then assess.",
      },
      {
        question: "Is a drone facade survey cheaper than abseiling?",
        answer:
          "For inspection, usually yes. A drone covers a whole elevation in hours, with no rigging or access equipment.",
      },
    ],
  },
  "insurance-claims-survey": {
    explainer:
      "After a storm, fire or flood, a drone survey records the damage safely and quickly. Every photo is dated and geo-tagged, which gives insurers and loss adjusters clear evidence and helps claims move faster. It is especially useful where the roof or building is unsafe to access.",
    priceFactors: [
      "Size of the property and the area of damage",
      "Photos only, or a written evidence report",
      "Urgency: same-day call-outs cost more",
      "Access and airspace around the site",
    ],
    faqs: [
      {
        question: "Will my insurer accept drone photos as evidence?",
        answer:
          "Most insurers and loss adjusters accept dated, geo-tagged drone images. Check with your insurer if they need a particular report format.",
      },
      {
        question: "How fast can I get a storm damage survey in {place}?",
        answer:
          "Many pilots can fly within a day or two of a storm, weather permitting. Mark your brief as urgent.",
      },
    ],
  },
  "wind-turbine-inspection": {
    explainer:
      "A drone wind turbine inspection photographs each blade on all four sides while the turbine is stopped. Software or an engineer then reviews the images for leading-edge erosion, cracks, lightning damage and delamination. It is far quicker than rope access and gives a consistent record year on year.",
    priceFactors: [
      "Number of turbines and their size",
      "Image capture only, or full defect analysis and grading",
      "Travel to remote sites",
      "Weather windows: inspections need low wind",
    ],
    faqs: [
      {
        question: "How long does a drone wind turbine inspection take?",
        answer:
          "Usually under an hour per turbine once the turbine is stopped and locked. Large farms can be inspected over a few days.",
      },
      {
        question: "Can drones inspect small single turbines in {place}?",
        answer:
          "Yes. Farms, businesses and community projects with one or two turbines use drone inspections as an affordable alternative to rope access.",
      },
    ],
  },
  "telecom-mast-inspection": {
    explainer:
      "Drones capture every antenna, mount and cable on a telecom mast in one short visit. The images and 3D model give engineers accurate heights, angles and conditions for site audits and upgrade planning, without sending climbers up the structure.",
    priceFactors: [
      "Number of sites and their height",
      "Imagery only, or 3D model and measurements",
      "Rooftop sites in cities need more permissions",
      "Travel between sites",
    ],
    faqs: [
      {
        question: "Can a drone measure antenna tilt and azimuth?",
        answer:
          "Yes. Photogrammetry and close-up imagery let engineers measure antenna height, azimuth and tilt from the drone data.",
      },
      {
        question: "Do drones interfere with telecom equipment?",
        answer:
          "Professional pilots follow procedures and keep safe distances. Drones are now a standard tool for mast surveys.",
      },
    ],
  },
  "power-line-inspection": {
    explainer:
      "Drones fly along overhead lines and around poles and substations, capturing visual and thermal images of insulators, joints and fittings. Hot spots, damaged components and trees growing too close to lines show up clearly, so utilities can plan repairs before failures happen.",
    priceFactors: [
      "Line length or number of structures",
      "Visual only, or visual plus thermal",
      "Beyond-visual-line-of-sight permissions for long routes",
      "Access, terrain and travel",
    ],
    faqs: [
      {
        question: "Do drone pilots need special permission for power line work?",
        answer:
          "Often, yes. Long linear surveys may need extra permissions, and operators must follow the utility's safety rules. Choose a pilot with utility experience.",
      },
      {
        question: "Can a drone find faults in power lines?",
        answer:
          "Thermal cameras show overheating joints and components, and close-up images show cracked insulators and damaged fittings.",
      },
    ],
  },
  "bridge-inspection": {
    explainer:
      "Drone bridge and infrastructure inspections capture close-up images of decks, piers, bearings and joints, including underneath where access is hard. They reduce the need for lane closures and access platforms, and the data can be turned into 3D models for engineers to measure and compare over time.",
    priceFactors: [
      "Size and complexity of the structure",
      "Access underneath and around water or rail",
      "Imagery only, or 3D models and defect reports",
      "Permissions, road or rail possessions and site safety",
    ],
    faqs: [
      {
        question: "Can drones inspect underneath a bridge?",
        answer:
          "Yes. Pilots use drones with upward-facing cameras or collision-tolerant drones to inspect bearings and the underside of decks.",
      },
      {
        question: "Do drone inspections replace engineers?",
        answer:
          "No. The drone collects the images, and a qualified engineer assesses them. It makes the engineer's job safer and faster.",
      },
    ],
  },
  "confined-space-inspection": {
    explainer:
      "Confined space drones sit inside a protective cage and carry their own lights, so they can bump into walls and keep flying. They go inside tanks, boilers, silos, sewers and ducts and send back live video, which means engineers can inspect without the risk of entering the space.",
    priceFactors: [
      "Size and number of spaces to inspect",
      "Access points and how the asset is isolated",
      "Video only, or 3D models and measured defects",
      "Specialist drones such as caged collision-tolerant models",
    ],
    faqs: [
      {
        question: "Is a confined space drone inspection safer?",
        answer:
          "Yes. Nobody has to enter the space for the inspection, which removes the main hazards of confined space work.",
      },
      {
        question: "What can a confined space drone inspect?",
        answer:
          "Tanks, silos, boilers, furnaces, chimneys, sewers, culverts, ducts and roof voids are common jobs.",
      },
    ],
  },
  "stockpile-volume-survey": {
    explainer:
      "A drone flies over the stockpiles in a grid and the images are processed into a 3D surface. Software then measures the volume of each pile. It is safer than walking piles with a GPS pole, covers a whole site in one flight, and gives consistent figures for monthly stock checks.",
    priceFactors: [
      "Site area and number of stockpiles",
      "Accuracy needed and ground control points",
      "One-off survey or regular monthly visits",
      "Reporting formats and CAD outputs",
    ],
    faqs: [
      {
        question: "How accurate is a drone stockpile survey?",
        answer:
          "With ground control, drone volume surveys are typically within one to two percent of the true volume, which is good enough for stock reconciliation.",
      },
      {
        question: "How long does a stockpile survey take?",
        answer:
          "Most sites are flown in under an hour, with the volume report ready within a couple of days.",
      },
    ],
  },
  "3d-modelling": {
    explainer:
      "Drone 3D modelling uses hundreds of overlapping photos to build a measured, textured model of a building or site. Architects, planners and owners use the models to measure, design, share and keep a permanent record, and they can be viewed in a browser without special software.",
    priceFactors: [
      "Size and detail of the subject",
      "Accuracy needed and ground control",
      "Outputs: mesh, point cloud, CAD drawings or an online viewer",
      "Combining aerial and ground photos for full detail",
    ],
    faqs: [
      {
        question: "What file formats do drone 3D models come in?",
        answer:
          "Common formats are OBJ and FBX for meshes, LAS for point clouds, and DWG or DXF drawings for CAD. Ask for what your software uses.",
      },
      {
        question: "Can I use a drone 3D model for a planning application?",
        answer:
          "Yes. Models help show the site in context and produce accurate elevations and roof plans.",
      },
    ],
  },
  "agricultural-survey": {
    explainer:
      "Agricultural drone surveys use multispectral cameras that see light the human eye cannot. Healthy and stressed plants reflect it differently, so the maps show crop health, disease, pests and drainage problems weeks before they are visible from the ground. Farmers use the maps to scout and to apply inputs only where needed.",
    priceFactors: [
      "Number of hectares or acres",
      "Multispectral or standard camera",
      "One-off survey or a season of repeat flights",
      "Analysis and prescription maps",
    ],
    faqs: [
      {
        question: "What is an NDVI map?",
        answer:
          "NDVI is a measure of plant health calculated from multispectral images. On the map, healthy crops show one colour and stressed areas another, so you can see problems at a glance.",
      },
      {
        question: "How often should crops be surveyed by drone?",
        answer:
          "At key growth stages, often two to four times a season, and after events like storms or flooding.",
      },
    ],
  },
  "crop-spraying": {
    explainer:
      "Spray drones carry tanks of crop protection products, fertiliser or seed and fly pre-planned routes over the field. They reach steep, wet and small fields that tractors cannot, and they apply products precisely. Spray drone work is tightly regulated, so only use operators with the right approvals.",
    priceFactors: [
      "Area to treat and application rate",
      "Product type and buffer zone requirements",
      "Field access, slope and obstacles",
      "Permissions required in your country",
    ],
    faqs: [
      {
        question: "Is drone crop spraying legal in {place}?",
        answer:
          "Drone spraying needs specific approvals in most countries, covering the aircraft, the operator and the products. Ask your operator to show their permissions before booking.",
      },
      {
        question: "What can spray drones apply?",
        answer:
          "Approved crop protection products, liquid fertilisers, and seed for cover crops, depending on the approvals the operator holds.",
      },
    ],
  },
  "tree-survey": {
    explainer:
      "Drone tree and forestry surveys map whole woodlands from above, measuring canopy height, counting trees and spotting dead or diseased crowns. Close-up flights help arborists check individual trees for ash dieback or damage. Ecologists use the maps for habitat surveys and biodiversity baselines.",
    priceFactors: [
      "Area of woodland or number of trees",
      "Standard imagery, multispectral or LiDAR",
      "Close-up inspection of individual trees",
      "Reporting and GIS outputs",
    ],
    faqs: [
      {
        question: "Can a drone survey find ash dieback?",
        answer:
          "Yes. Close-up and multispectral imagery shows the crown dieback typical of ash dieback, helping prioritise trees for an arborist's inspection.",
      },
      {
        question: "Can drones survey trees near roads and railways?",
        answer:
          "Yes. Drone surveys are a safe way to check trees along transport routes without lane closures.",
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
