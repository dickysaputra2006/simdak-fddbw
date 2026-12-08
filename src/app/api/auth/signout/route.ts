import { NextResponse } from "next/server";
import { DEMO_ROLE_COOKIE_NAME, getSessionCookieName } from "@/features/auth/session";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const cookieName = getSessionCookieName();
  const response = NextResponse.json(
    { signedOut: true },
    {
      headers: {
        // Pembersihan sesi penuh dan data situs peramban melalui header Clear-Site-Data
        "Clear-Site-Data": '"cookies", "storage"',
      },
    },
  );

  response.cookies.delete(cookieName);
  response.cookies.delete("simdak_session");
  response.cookies.delete(DEMO_ROLE_COOKIE_NAME);

  return response;
}
