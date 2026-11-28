import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { IMPORT_COLUMNS, toCsv } from "@/lib/outreach";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAdminAuthenticated()) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const csv = toCsv(
    [...IMPORT_COLUMNS],
    [
      [
        "uk",
        "Example Aerial Surveys Ltd",
        "company",
        "12345678",
        "",
        "Leeds",
        "West Yorkshire",
        "https://example-aerial.co.uk",
        "info@example-aerial.co.uk",
        "https://example-aerial.co.uk/contact",
        "",
        "roof-inspection;construction-progress",
        "Roof and building surveys across Yorkshire.",
        "https://example-aerial.co.uk https://find-and-update.company-information.service.gov.uk/company/12345678",
      ],
    ],
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="prospects-template.csv"',
    },
  });
}
