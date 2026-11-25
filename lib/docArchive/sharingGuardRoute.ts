import { NextResponse } from "next/server";
import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { getArchiveLevelForUser, type ArchiveLevel } from "@/lib/docArchive/groupShareExpansion";
import { checkSharingChange } from "@/lib/docArchive/sharingGuard";

// Route-side wrapper around checkSharingChange: looks up the subject's
// Archive level and returns either a 403 response to send back, or the
// level (reused by the POST handler to derive the grant bundle).
export async function enforceSharingChange(
  ctx: ArchiveContextInput,
  ownerUserId: string | null,
  subjectType: "user" | "role",
  subjectId: string,
): Promise<{ response: NextResponse } | { level: ArchiveLevel | null }> {
  const level = subjectType === "user" ? await getArchiveLevelForUser(ctx.companyId, subjectId) : null;
  const decision = checkSharingChange({ callerUserId: ctx.userId, ownerUserId, subjectType, subjectId, subjectLevel: level });
  if (!decision.ok) {
    return { response: NextResponse.json({ ok: false, reason: decision.reason }, { status: 403 }) };
  }
  return { level };
}
