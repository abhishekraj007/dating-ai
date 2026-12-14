import { NextResponse, type NextRequest } from "next/server";

const GEO_HEADER_NAMES = [
  "cf-ipcountry",
  "x-vercel-ip-country",
  "cloudfront-viewer-country",
  "fly-client-country",
  "x-country-code",
] as const;

const INVALID_COUNTRY_CODES = new Set(["XX", "T1"]);

export async function GET(request: NextRequest) {
  let countryCode: string | null = null;

  for (const header of GEO_HEADER_NAMES) {
    const raw = request.headers.get(header)?.trim().toUpperCase();
    if (raw && /^[A-Z]{2}$/.test(raw) && !INVALID_COUNTRY_CODES.has(raw)) {
      countryCode = raw;
      break;
    }
  }

  return NextResponse.json(
    { countryCode },
    { headers: { "Cache-Control": "no-store" } },
  );
}
