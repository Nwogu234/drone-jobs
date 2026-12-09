import type { MarketCode } from "./markets";

/**
 * Plain-language drone rules per launch market, for the drone laws guides.
 * Keep it to facts a client or pilot can check on the regulator's site, and
 * update `REGULATIONS_REVIEWED` whenever this file is checked.
 */
export const REGULATIONS_REVIEWED = "November 2026";

export interface CertificationGuide {
  /** One sentence on how long it usually takes to be ready for paid work. */
  time: string;
  /** One or two sentences on the main costs. Say when a figure is a typical market price, not a fee. */
  costs: string;
  /** Ordered steps from zero to legally flying for money. */
  steps: { title: string; detail: string }[];
  /**
   * Training providers to recommend on the certification guide. Empty until
   * partner or affiliate deals are in place; add `{ name, url, note }` entries
   * (affiliate URLs are fine, they render with rel="sponsored").
   */
  trainingPartners?: { name: string; url: string; note?: string }[];
}

export interface CountryRules {
  authority: string;
  authorityUrl: string;
  /** More official sites to link, e.g. a city regulator or the registration portal. */
  otherLinks?: { label: string; url: string }[];
  /** Usual height limit for routine flights, if the country sets a simple one. */
  maxHeight?: string;
  /** Who needs to register, in one sentence. */
  registration: string;
  /** What a pilot needs to fly for money, in one sentence. */
  commercial: string;
  /** Insurance position, in one sentence. */
  insurance: string;
  /** Whether a licence from another country counts here, in plain words. */
  foreignPilots: string[];
  /** Step-by-step route to becoming a certified commercial pilot. */
  certification: CertificationGuide;
}

export const COUNTRY_RULES: Record<MarketCode, CountryRules> = {
  uk: {
    authority: "UK Civil Aviation Authority (CAA)",
    authorityUrl: "https://www.caa.co.uk/drones/",
    maxHeight: "120 m (400 ft) above the surface",
    registration:
      "Since 1 January 2026, anyone flying a drone of 100 g or more needs a CAA Flyer ID, and the owner needs an Operator ID for drones of 250 g or more, or 100 g or more with a camera.",
    commercial:
      "Paid work is allowed in the Open category with just a Flyer ID, an Operator ID and insurance, but most survey and inspection jobs near people and buildings need an A2 CofC or a GVC with an Operational Authorisation.",
    insurance:
      "Anyone flying for money must hold liability insurance that meets EC 785/2004.",
    foreignPilots: [
      "A drone licence from another country does not replace the UK ones. Visiting pilots still pass the free CAA test for a Flyer ID and register for an Operator ID before flying.",
      "Since Brexit, UK and EU drone certificates are separate systems, so plan to take the UK A2 CofC or GVC if your work needs them.",
    ],
    certification: {
      time: "You can start paid work the same day: a Flyer ID, an Operator ID and insurance let you take paid jobs in the A1 and A3 Open subcategories. An A2 CofC takes a few days. A GVC plus an Operational Authorisation usually takes 4 to 8 weeks.",
      costs:
        "The Flyer ID test is free and lasts five years. The Operator ID costs £12.34 a year. Training providers commonly charge around £100 to £300 for the A2 CofC and £600 to £1,200 for a GVC. Those are typical market prices, not CAA fees.",
      steps: [
        {
          title: "Get your Flyer ID",
          detail: "Pass the free CAA online theory test. You need it for any drone of 100 g or more, and before any other qualification.",
        },
        {
          title: "Register for an Operator ID",
          detail:
            "Needed for drones of 250 g or more, or 100 g or more with a camera. You must be 18 or over. Label every drone with the number.",
        },
        {
          title: "Choose a class-marked drone",
          detail:
            "New drones sold in the UK since 1 January 2026 carry a UK0 to UK6 class mark. UK0 to UK2 covers most starter work. Older drones can still fly under the weight-based rules.",
        },
        {
          title: "Take the A2 CofC",
          detail:
            "A theory course and exam with a CAA-recognised provider. It lets you fly a UK2 drone closer to people, though never over them and not within 30 m of uninvolved people (5 m in low-speed mode).",
        },
        {
          title: "Get commercial insurance",
          detail: "Liability cover that meets EC 785/2004. Clients will ask for the certificate.",
        },
        {
          title: "Move up to the Specific category when you need it",
          detail:
            "For work the Open category does not allow, take a GVC (issued until 31 December 2027, then replaced by the RPC-L1) and apply to the CAA for an Operational Authorisation.",
        },
      ],
    },
  },
  ca: {
    authority: "Transport Canada",
    authorityUrl: "https://tc.canada.ca/en/aviation/drone-safety",
    maxHeight: "122 m (400 ft) above ground level",
    registration:
      "Every drone of 250 g or more must be registered with Transport Canada ($10 per drone) and marked with its number.",
    commercial:
      "A Basic or Advanced Operations Pilot Certificate is needed. Advanced is required for controlled airspace and for flying near or over people.",
    insurance:
      "Insurance is not set by a single rule for every flight, but clients should expect at least $1M aviation liability cover from a commercial pilot.",
    foreignPilots: [
      "Transport Canada says a foreign pilot flying a drone of 250 g or more needs a Canadian drone pilot certificate, even if they are licensed at home. There are no credits for foreign licences.",
      "Foreign pilots also need a Special Flight Operations Certificate. For paid work it is only open to citizens and companies of countries with a listed trade agreement, such as the UK, the USA and Australia, and it takes about 60 business days.",
    ],
    certification: {
      time: "The Basic certificate is issued the moment you pass the online exam, and Canada's rules do not separate paid from unpaid flying, so Basic is enough for paid work away from people and outside controlled airspace. Advanced usually takes a few weeks, including the flight review.",
      costs:
        "Registration is $10 per drone and each online exam is about $10. The Level 1 Complex exam is $50 and its certificate $125. Flight reviews and ground school are priced by each flight school.",
      steps: [
        {
          title: "Register your drone",
          detail: "Register every drone of 250 g or more in the Drone Management Portal ($10) and mark the registration number on it.",
        },
        {
          title: "Pass the Basic exam",
          detail:
            "The Small Basic Exam is online: 35 questions in 90 minutes, 65% to pass, age 14 or over. It gives you the Pilot Certificate – Basic Operations.",
        },
        {
          title: "Go Advanced for city work",
          detail:
            "The Advanced Exam (50 questions, 80% to pass, age 16 or over) plus a flight review with a flight reviewer. You need it for controlled airspace and for flying near people, which covers most paid jobs in towns.",
        },
        {
          title: "Get liability insurance",
          detail: "Most clients expect at least $1M of aviation liability cover.",
        },
        {
          title: "Check airspace before every job",
          detail: "Use Transport Canada's NAV Drone tool to check the site and request permission in controlled airspace.",
        },
        {
          title: "Add Level 1 Complex for long-range work",
          detail:
            "Since November 2025, lower-risk flights beyond visual line of sight in rural areas need the Level 1 Complex certificate (20 hours of ground school, age 18 or over) and an RPAS Operator Certificate.",
        },
      ],
    },
  },
  au: {
    authority: "Civil Aviation Safety Authority (CASA)",
    authorityUrl: "https://www.casa.gov.au/drones",
    maxHeight: "120 m (400 ft) above ground level",
    registration: "Drones flown for business or as part of a job must be registered with CASA, whatever their weight.",
    commercial:
      "Most commercial work needs a Remote Pilot Licence (RePL) and a Remote Operator's Certificate (ReOC). Some small-drone work fits the excluded category with operator accreditation.",
    insurance:
      "Public liability insurance is expected for commercial work. AUD $10M is the common standard.",
    foreignPilots: [
      "A foreign licence does not automatically count in Australia. The simplest route for paid work is CASA's free online operator accreditation, which lets you fly a drone up to 2 kg under the standard operating conditions.",
      "A drone registered in another country cannot be registered in Australia; you apply to CASA through myCASA for permission to fly it. For bigger work, get an Australian Remote Pilot Licence.",
    ],
    certification: {
      time: "Paid work with a drone up to 2 kg can start within a day: an ARN, free operator accreditation and registration are all online. A RePL course usually takes a few days to two weeks.",
      costs:
        "Operator accreditation is free. Registration is free for drones of 500 g or less and A$40 per drone above that, for 12 months. RePL courses commonly cost A$800 to A$2,500, which is a typical market price, not a CASA fee.",
      steps: [
        {
          title: "Get an ARN",
          detail: "Create a myCASA account and get your Aviation Reference Number.",
        },
        {
          title: "Register every work drone",
          detail: "Any drone flown for business must be registered, even ones under 250 g.",
        },
        {
          title: "Earn operator accreditation",
          detail:
            "A free online video and quiz (age 16 or over, valid for 3 years). With it and registration you can fly drones up to 2 kg for money under the standard operating conditions, with no RePL or ReOC.",
        },
        {
          title: "Stay inside the standard conditions",
          detail:
            "Within line of sight, below 120 m, at least 30 m from people, never over crowds, and away from controlled aerodromes.",
        },
        {
          title: "Get a RePL for bigger work",
          detail:
            "For drones over 2 kg, or work outside the standard conditions, train for a Remote Pilot Licence and fly under a ReOC, your own or an employer's.",
        },
        {
          title: "Get insured",
          detail: "Public liability cover. A$10M is the level most clients ask for.",
        },
      ],
    },
  },
  ie: {
    authority: "Irish Aviation Authority (IAA)",
    authorityUrl: "https://www.iaa.ie/general-aviation/drones",
    maxHeight: "120 m (400 ft) above the surface",
    registration: "Operators of drones weighing 250 g or more, or with a camera, must register with the IAA.",
    commercial:
      "Ireland follows the EU drone rules. A1/A3 training is the minimum, an A2 certificate is needed for flying closer to people, and Specific category work needs an IAA authorisation or declaration.",
    insurance: "Commercial operators must hold liability insurance that meets EC 785/2004.",
    foreignPilots: [
      "Ireland uses the EU drone rules, so A1/A3, A2 and STS certificates from any EU country (plus Norway, Iceland, Liechtenstein and Switzerland) are valid here, and you only register once, in your home EU country.",
      "Pilots from outside the EU, including the UK, register with the first EU country they plan to fly in and take the EU online tests. UK certificates are not accepted in the EU.",
    ],
    certification: {
      time: "Registration, the free A1/A3 test and insurance can all be done in a day, which is enough for paid work in the A1 and A3 Open subcategories. The A2 adds a proctored exam a few days later.",
      costs:
        "The IAA's online A1/A3 course and test cost nothing. Operator registration is about €30 and lasts two years. Specific category training is priced by each training organisation.",
      steps: [
        {
          title: "Register as an operator",
          detail: "Register on the IAA MySRS portal (drones of 250 g or more, or with a camera) and put your operator number on every drone.",
        },
        {
          title: "Pass A1/A3 online",
          detail: "The free IAA course takes about 15 minutes, then a 40-question test with a 75% pass mark.",
        },
        {
          title: "Take the A2 for closer flights",
          detail: "Do practical self-training, then pass the proctored A2 theory exam through MySRS to fly a C2 drone closer to people.",
        },
        {
          title: "Get liability insurance",
          detail: "Cover that meets EC 785/2004 for any paid flying.",
        },
        {
          title: "Move to the Specific category when needed",
          detail:
            "Work outside the Open category needs a declaration under a standard scenario or an IAA operational authorisation, plus a remote pilot competency certificate from a recognised training organisation.",
        },
      ],
    },
  },
  ae: {
    authority: "General Civil Aviation Authority (GCAA), with the Dubai Civil Aviation Authority (DCAA) in Dubai",
    authorityUrl: "https://www.gcaa.gov.ae",
    otherLinks: [
      { label: "Dubai Civil Aviation Authority (DCAA)", url: "https://www.dcaa.gov.ae" },
      { label: "UAE drone registration (drones.gov.ae)", url: "https://drones.gov.ae" },
    ],
    maxHeight: "400 ft (about 120 m) above ground level",
    registration: "Every drone and its operator must be registered with the GCAA before flying, through drones.gov.ae and UAE Pass.",
    commercial:
      "Individuals may not fly drones for money. Commercial work needs a company with GCAA operator authorisation plus a permit for each flight in restricted zones, and the DCAA's rules apply in Dubai.",
    insurance: "Commercial UAV liability insurance is required as part of operator approval.",
    foreignPilots: [
      "A foreign drone licence does not allow paid work in the UAE. Individuals cannot fly for money at all; commercial drone work runs through a UAE-licensed company with GCAA operator authorisation.",
      "Personal drone permits are for UAE residents, so visitors should work with a local licensed company for any paid job.",
    ],
    certification: {
      time: "Operator authorisation takes about 3 weeks, and each flight permit in a restricted zone up to 14 working days.",
      costs:
        "Operator authorisation includes a GCAA e-publications subscription of AED 1,200. Training centres, the trade licence and insurance are priced separately.",
      steps: [
        {
          title: "Know the rule",
          detail:
            "Personal drone permits are for UAE residents and for recreation only. Paid drone work must run through a company.",
        },
        {
          title: "Set up or join a licensed company",
          detail: "You need a trade licence that covers aerial photography, surveying or drone services, or a job with a company that has one.",
        },
        {
          title: "Train at a GCAA-accredited centre",
          detail: "Get the training certificate the GCAA asks for when you register as a pilot.",
        },
        {
          title: "Get operator authorisation",
          detail:
            "The company gets GCAA security clearance, sends its operator registration letter to the GCAA, and subscribes to GCAA e-publications. It usually takes about 3 weeks, and it does not yet let you fly.",
        },
        {
          title: "Register pilots and drones",
          detail: "Register on drones.gov.ae with UAE Pass and upload the training certificate.",
        },
        {
          title: "Get a permit for each job",
          detail:
            "Apply for operation permission for each flight in a red zone (up to 14 working days) and for security clearance for camera use. In Dubai, follow the DCAA process.",
        },
      ],
    },
  },
  za: {
    authority: "South African Civil Aviation Authority (SACAA)",
    authorityUrl: "https://www.caa.co.za/industry-information/uas/",
    maxHeight: "120 m (400 ft) above ground level for approved commercial operations",
    registration: "Each aircraft used commercially needs SACAA registration and an RPAS Letter of Approval.",
    commercial:
      "The pilot needs a Remote Pilot Licence (RPL), and commercial work must run under an RPAS Operator Certificate (ROC).",
    insurance: "Commercial operators must carry third-party liability insurance under Part 101.",
    foreignPilots: [
      "A foreign licence does not let you fly commercially in South Africa on its own. The SACAA can credit foreign theory training and other experience towards a South African Remote Pilot Licence, so you may not have to start from zero.",
      "You still need the South African licence, a registered drone and an operator certificate, your own or a South African company's.",
    ],
    certification: {
      time: "RPL training usually takes 6 to 8 weeks. Your own operator certificate can take many months, so most new pilots start by flying for a company that already has one.",
      costs:
        "The main cost is RPL training at an approved training organisation. From 1 October 2026 the SACAA charges R1,068 for the remote pilot licence, R922 to register a drone and R8,089 for a commercial operating certificate.",
      steps: [
        {
          title: "Get an aviation medical",
          detail: "You need a current medical assessment from an aviation medical examiner, and you must be 18 or over.",
        },
        {
          title: "Train at an approved ATO",
          detail:
            "Theory and practical training at a SACAA-approved training organisation, plus the radiotelephony exam and English proficiency at level 4. The school then applies for your Remote Pilot Licence.",
        },
        {
          title: "Register the drone",
          detail: "Register it with the SACAA (form CA-47R1, R922) and get its RPAS Letter of Approval.",
        },
        {
          title: "Fly under an operator certificate",
          detail:
            "Commercial flights must run under an RPAS Operator Certificate (ROC). Apply for your own, or fly as a licensed pilot for a company that holds one while you build experience.",
        },
        {
          title: "Get third-party insurance",
          detail: "Part 101 requires third-party liability cover for commercial operations.",
        },
      ],
    },
  },
  de: {
    authority: "Luftfahrt-Bundesamt (LBA)",
    authorityUrl: "https://www.lba.de",
    maxHeight: "120 m (400 ft) above the surface",
    registration: "Operators of drones weighing 250 g or more, or with a camera, must register with the LBA and display their e-ID.",
    commercial:
      "Germany follows the EU drone rules. A1/A3 is the minimum, A2 or an STS certificate is needed closer to people, and Specific category work needs an authorisation.",
    insurance: "Liability insurance is mandatory for every drone flight in Germany, private or commercial.",
    foreignPilots: [
      "Germany uses the EU drone rules, so A1/A3, A2 and STS certificates from any EU country (plus Norway, Iceland, Liechtenstein and Switzerland) are valid here, and you only register once, in your home EU country.",
      "Pilots from outside the EU, including the UK, register with the first EU country they plan to fly in and take the EU online tests. UK certificates are not accepted in the EU. Liability insurance is always required in Germany.",
    ],
    certification: {
      time: "Insurance, registration and A1/A3 can all be done in a day, which is enough for paid work in the A1 and A3 Open subcategories. The A2 needs a booked exam at a test centre.",
      costs:
        "LBA registration costs €20 (about an hour online). The A1/A3 certificate costs €25 and the A2 certificate €30 from the LBA, plus whatever the test centre charges for the exam.",
      steps: [
        {
          title: "Get drone liability insurance first",
          detail: "It is mandatory for every flight in Germany, and ordinary private liability policies rarely cover drones.",
        },
        {
          title: "Register with the LBA",
          detail: "Needed for drones of 250 g or more, or with a camera. Put your e-ID on every drone.",
        },
        {
          title: "Pass A1/A3 online",
          detail: "LBA online training and a 40-question exam. The certificate costs €25 and lasts five years.",
        },
        {
          title: "Take the A2 for closer flights",
          detail: "Declare your practical self-training, then sit the 30-question A2 exam at an LBA-recognised test centre. €30, valid five years.",
        },
        {
          title: "Check geo-zones before each job",
          detail: "Use the national dipul map. Residential areas, industrial sites and some roads need extra permission.",
        },
        {
          title: "Specific category when needed",
          detail: "Work outside the Open category needs an STS declaration or an LBA operating authorisation.",
        },
      ],
    },
  },
  ng: {
    authority: "Nigerian Civil Aviation Authority (NCAA)",
    authorityUrl: "https://ncaa.gov.ng",
    maxHeight: "120 m (400 ft) above ground level",
    registration: "Every drone must be registered with the NCAA, with an End-User Certificate from the Office of the National Security Adviser (ONSA).",
    commercial:
      "Commercial operators need an NCAA RPAS Operator Certificate (ROC) and a licensed remote pilot, under Part 21 of the Nigeria Civil Aviation Regulations. Commercial flights also need ONSA security clearance.",
    insurance: "Insurance covering the drone and third-party risk is required, with proof lodged with the NCAA.",
    foreignPilots: [
      "A licence from another country, including the UK, is not enough to fly for money in Nigeria. Foreign operators need NCAA approval, applied for at least 90 days ahead, plus ONSA security clearance.",
      "For a short job, the NCAA can give a temporary authorisation of up to 21 days, but it requires an operator certificate from the pilot's home country. The quickest practical route is often to fly for a Nigerian company that already holds an NCAA operator certificate.",
    ],
    certification: {
      time: "Registration and pilot training take a few weeks. An operator certificate should be applied for at least 90 days before you plan to start paid work.",
      costs:
        "The NCAA says drone registration costs ₦5,000, and ONSA End-User Certificate applications are free. Remote pilot training courses are advertised at around ₦150,000 and take 4 to 6 weeks.",
      steps: [
        {
          title: "Get an ONSA End-User Certificate",
          detail: "Every drone imported or bought in Nigeria needs one. Applications are free and the certificate lasts a year.",
        },
        {
          title: "Register the drone with the NCAA",
          detail:
            "Use the NCAA RPAS portal: drone details, letter of intent, fee, ONSA screening, inspection, then your certificate. Registration alone does not allow paid work.",
        },
        {
          title: "Get a Remote Pilot Licence",
          detail: "You must be 18 or over, hold an aviation medical, complete training and pass a skill test.",
        },
        {
          title: "Get insured",
          detail: "Cover for the drone and third-party risk, with proof given to the NCAA.",
        },
        {
          title: "Fly for pay under an ROC",
          detail:
            "Apply for your own RPAS Operator Certificate (statement of intent, operations manual, security programme, demonstration flight) at least 90 days ahead, or fly as a licensed pilot for a company that already holds one while yours is processed.",
        },
        {
          title: "Plan every job properly",
          detail:
            "File a flight plan, get ATC clearance in controlled airspace and written consent from the landowner. Stay at or below 120 m, by day, and at least 30 m from people.",
        },
      ],
    },
  },
  us: {
    authority: "Federal Aviation Administration (FAA)",
    authorityUrl: "https://www.faa.gov/uas",
    otherLinks: [
      { label: "FAA DroneZone (registration)", url: "https://faadronezone-access.faa.gov/" },
      { label: "Information for international operators", url: "https://www.faa.gov/uas/resources/foreign_operators" },
    ],
    maxHeight: "400 ft (122 m) above ground level",
    registration:
      "Every drone flown for work must be registered with the FAA ($5, valid three years), marked with its number and broadcast Remote ID.",
    commercial:
      "Paid work needs an FAA Remote Pilot Certificate under Part 107: pass the knowledge test, then keep it current with free online recurrent training every 24 months.",
    insurance:
      "The FAA does not require insurance, but most commercial clients ask for liability cover, often $1M, and some states and cities add their own rules.",
    foreignPilots: [
      "The FAA does not accept drone licences from other countries. To fly as pilot in command for pay you need an FAA Remote Pilot Certificate, and the knowledge test is taken at a testing centre in the US.",
      "Foreign operators also need US Department of Transportation economic authority (usually a foreign aircraft permit) for commercial work, and a drone registered abroad needs an FAA Notice of Identification before it flies.",
    ],
    certification: {
      time: "Most people study for one to three weeks, book the knowledge test, and get a temporary certificate soon after passing, so paid work can start within about a month.",
      costs:
        "The FAA says testing centres charge about $175 for the initial knowledge test. Registration is $5 per drone for three years and recurrent training is free online. Liability insurance is usually the biggest yearly cost.",
      steps: [
        {
          title: "Get an FTN in IACRA",
          detail: "Create an FAA Tracking Number (FTN) in IACRA before you book the test. You must be 16 or over.",
        },
        {
          title: "Pass the Part 107 knowledge test",
          detail: "Book the Unmanned Aircraft General (UAG) test at an FAA-approved testing centre (about $175). You need 70% to pass.",
        },
        {
          title: "Apply for your certificate",
          detail: "Fill in FAA Form 8710-13 in IACRA with your test ID. After a TSA security check you get a temporary certificate, then the plastic card by post.",
        },
        {
          title: "Register your drone and check Remote ID",
          detail: "Register it under Part 107 in FAA DroneZone ($5), mark the number on the drone and make sure it broadcasts Remote ID.",
        },
        {
          title: "Get airspace permission when needed",
          detail: "Use LAANC (through apps such as Aloft or Autel Explorer) for near-instant approval in controlled airspace, or apply in DroneZone.",
        },
        {
          title: "Stay current and insured",
          detail: "Do the free online recurrent course every 24 months, and carry liability insurance because most clients will ask for it.",
        },
      ],
    },
  },
};
