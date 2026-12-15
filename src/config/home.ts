/**
 * Home page copy and the claims it may make.
 *
 * The words come from the owner's homepage brief (15 Dec 2026). Do not add
 * reviews, numbers or proof that the site cannot back up.
 */

/**
 * Claims that need evidence before they go live. Both are off until there are
 * enough pilots and measured reply times to back them up (UK advertising rules
 * treat a claim you cannot support as misleading). Switch one on here and the
 * hero, trust strip and FAQ pick it up.
 */
export const HOME_CLAIMS = {
  /** "UK wide" in the trust strip, shown to UK visitors only. */
  ukWide: false,
  /** "Pilots often reply within about 30 minutes" in the hero, trust strip and FAQ. */
  replyTime: false,
} as const;

/** Photos: free Unsplash License photos, saved in public/photos. Credits in docs/photos.md. */
export const HOME_PHOTOS = {
  hero: { src: "/photos/hero-street.jpg", alt: "A street of houses and gardens seen from a drone" },
  roofs: { src: "/photos/roofs.jpg", alt: "Tiled roofs seen from above" },
  venue: { src: "/photos/venue.jpg", alt: "A manor house and its gardens seen from a drone" },
  site: { src: "/photos/site.jpg", alt: "A construction site between houses, straight down from a drone" },
  solar: { src: "/photos/solar.jpg", alt: "Rows of solar panels in a green field from the air" },
  estate: { src: "/photos/estate.jpg", alt: "Streets of terraced houses from high above" },
  village: { src: "/photos/village.jpg", alt: "A village among trees seen from the sky" },
} as const;

export const HOME_SECTIONS = [
  { id: "how", label: "How it works" },
  { id: "services", label: "Services" },
  { id: "pilots", label: "Pilots" },
  { id: "prices", label: "Prices" },
  { id: "faq", label: "FAQ" },
] as const;

export const HOME_SERVICES = [
  {
    title: "Roof inspections",
    body: "See the roof properly without scaffolding just to look.",
    photo: HOME_PHOTOS.roofs,
    service: "roof-inspection",
  },
  {
    title: "Weddings and events",
    body: "The day the way it looked, with everyone in it.",
    photo: HOME_PHOTOS.venue,
    service: "wedding-event-filming",
  },
  {
    title: "Construction and land",
    body: "The whole site at once, progress you can actually see.",
    photo: HOME_PHOTOS.site,
    service: "construction-progress",
  },
  {
    title: "Surveys and filming",
    body: "Solar, thermal, property, film and TV. Describe it and pilots who do it will reply.",
    photo: HOME_PHOTOS.solar,
    service: null,
  },
] as const;

export const HOME_STEPS = [
  { title: "Where", body: "Give the location." },
  { title: "When", body: "Say how soon." },
  { title: "What", body: "Pick a category or describe the job." },
  { title: "Post", body: "Your brief goes to pilots near you." },
] as const;

export const HOME_FAQ = [
  {
    question: "What does it cost?",
    answer: "It depends on the job. Posting your brief is free.",
  },
  ...(HOME_CLAIMS.replyTime
    ? [{ question: "How soon do pilots reply?", answer: "Often in about 30 minutes." }]
    : []),
  {
    question: "How do I pay?",
    answer: "You pay the pilot directly. There is no commission on your job.",
  },
  {
    question: "Can a drone fly anywhere?",
    answer: "No. Permission, airspace and safety come first.",
  },
];
