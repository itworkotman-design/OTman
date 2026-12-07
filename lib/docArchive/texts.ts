import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sanitizeBlogHtml } from "@/lib/blog/sanitizeRichText";

// Host-side storage for TEXT sections (ArchiveItemText) — same shape and
// lazy-provisioning as titles.ts, but a full text body rather than one short
// heading, so the cap is much larger (it also has to fit the formatting
// markup). The HTML is only sanitized, never reformatted, so blank lines,
// line breaks and repeated spaces are stored exactly as typed.
export const MAX_TEXT_LENGTH = 100_000;

// Same find-then-create race recovery as titles.ts's getOrCreateTitle.
export async function getOrCreateText(
  companyId: string,
  tenantId: string,
  itemId: string,
  sectionId: string,
): Promise<string> {
  const existing = await prisma.archiveItemText.findFirst({
    where: { sectionId, companyId, tenantId },
    select: { text: true },
  });
  if (existing) return existing.text;

  try {
    await prisma.archiveItemText.create({
      data: { companyId, tenantId, itemId, sectionId, text: "" },
    });
    return "";
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await prisma.archiveItemText.findFirst({
        where: { sectionId, companyId, tenantId },
        select: { text: true },
      });
      if (winner) return winner.text;
    }
    throw error;
  }
}

export type UpdateTextResult = { ok: true } | { ok: false; reason: "INVALID_DATA" };

export async function updateText(
  companyId: string,
  tenantId: string,
  itemId: string,
  sectionId: string,
  text: unknown,
): Promise<UpdateTextResult> {
  if (typeof text !== "string" || text.length > MAX_TEXT_LENGTH) return { ok: false, reason: "INVALID_DATA" };

  const sanitized = sanitizeBlogHtml(text);

  await prisma.archiveItemText.upsert({
    where: { sectionId },
    create: { companyId, tenantId, itemId, sectionId, text: sanitized },
    update: { text: sanitized },
  });

  return { ok: true };
}
