/**
 * Who runs Hire a Drone, for the Terms, Privacy Policy and emails.
 * UK law (Business Names Act 1985, E-Commerce Regulations 2002) requires a sole
 * trader using a business name to show their own name, an address for documents
 * and a contact email. Fill these in; pages leave out any line that is empty.
 */
export const LEGAL = {
  /** The owner's full legal name, e.g. "Clemence Example". */
  ownerName: "Clemence Nwogu",
  /** Address where legal documents can be sent (a registered address service is fine). */
  address: "43 Aylands Road, Enfield, EN3 6PW, United Kingdom",
  /** Email for questions, complaints and privacy requests. */
  contactEmail: "dispatch@hireadrone.co",
  /** Where the business is based, used when the address is not filled in yet. */
  region: "Enfield, London, England",
  /** ICO data protection fee registration number, if registered. */
  icoNumber: "",
  /** Date the Terms and Privacy Policy last changed. */
  updated: "25 December 2026",
} as const;

export function operatorLine(siteName: string): string {
  return LEGAL.ownerName
    ? `${siteName} is a trading name of ${LEGAL.ownerName}, a sole trader based in England`
    : `${siteName} is run by a sole trader based in ${LEGAL.region}`;
}
