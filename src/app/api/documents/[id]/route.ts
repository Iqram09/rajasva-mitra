import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { assertCanView } from "@/services/access";

export const dynamic = "force-dynamic";

/**
 * Serves a private document after an authorisation check.
 *  - Supabase storage: redirects to a 60-second signed URL.
 *  - Local storage: streams the bytes with hardened headers.
 * `?download=1` forces a download instead of inline preview.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const { id } = await ctx.params;

  const doc = await db.document.findUnique({
    where: { id },
    select: { applicationId: true, storageKey: true, mimeType: true, fileName: true },
  });
  if (!doc) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  try {
    await assertCanView(user, doc.applicationId);
  } catch (e) {
    if (isAppError(e)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    throw e;
  }

  const download = request.nextUrl.searchParams.get("download") === "1";
  const signed = await storage().signedUrl(doc.storageKey, 60, download ? doc.fileName : undefined);
  if (signed) {
    return NextResponse.redirect(signed, { status: 302, headers: { "Cache-Control": "no-store" } });
  }

  const bytes = await storage().get(doc.storageKey);
  const disposition = `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`;
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": disposition,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      // Only magic-byte-verified PDF/PNG/JPEG are ever stored, served with their exact type;
      // nosniff stops browsers from reinterpreting them as HTML/script.
      "X-Content-Type-Options": "nosniff",
    },
  });
}
