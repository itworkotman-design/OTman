import { NextResponse } from "next/server";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import { loadPersonCard, savePersonCard } from "@/lib/docArchive/people/personCard";
import { AccountingPeopleError, type AccountingPersonInput } from "@/lib/integrations/accounting/peopleClient";
import { getModuleAccess } from "@/lib/users/access";

type RouteContext = { params: Promise<{ itemId: string }> };

// The Person card on a person's Archive item (lib/docArchive/people/personCard.ts). The details live in the
// accounting app; this reads and saves them there.

function accountingFailure(error: unknown) {
  if (!(error instanceof AccountingPeopleError)) throw error;
  if (error.reason === "UNAVAILABLE") {
    return NextResponse.json({ ok: false, reason: "ACCOUNTING_UNAVAILABLE", message: error.message }, { status: 503 });
  }
  return NextResponse.json({ ok: false, reason: error.reason, message: error.message }, { status: error.status });
}

/**
 * `{ ok, card, canEdit }`; card null for an item with no person. `?reveal=1` shows the whole fødselsnummer to archive
 * admins (canEdit); for everyone else it stays masked.
 */
export async function GET(req: Request, { params }: RouteContext) {
  const result = await requireArchiveMembership(req);
  if ("error" in result) return result.error;

  const { itemId } = await params;
  const canEdit = getModuleAccess(result.membership, "ARCHIVE").level === "ADMIN";
  const reveal = canEdit && new URL(req.url).searchParams.get("reveal") === "1";
  const ctx = buildArchiveContext(result.session, result.membership);
  try {
    const card = await loadPersonCard(ctx, itemId, { reveal });
    return NextResponse.json({ ok: true, card, canEdit });
  } catch (error) {
    return accountingFailure(error);
  }
}

const TEXT_FIELDS = ["email", "phone", "nationalId", "orgNumber", "invoiceEmail"] as const;

/** The details to change: known fields only, strings trimmed ("" clears one, as null does), name never blank. */
function parseInput(body: unknown): AccountingPersonInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const entries = Object.entries(body);
  const input: AccountingPersonInput = {};
  for (const [key, value] of entries) {
    if (key === "name") {
      if (typeof value !== "string" || !value.trim()) return null;
      input.name = value.trim();
    } else if ((TEXT_FIELDS as readonly string[]).includes(key)) {
      if (value !== null && typeof value !== "string") return null;
      input[key as (typeof TEXT_FIELDS)[number]] = value?.trim() || null;
    } else {
      return null;
    }
  }
  return entries.length ? input : null;
}

/** Saves the details given in Accounting (archive admins); renames the item with the person. `{ ok, card }`. */
export async function PATCH(req: Request, { params }: RouteContext) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const input = parseInput(await req.json().catch(() => null));
  if (!input) return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });

  const { itemId } = await params;
  const ctx = buildArchiveContext(result.session, result.membership);
  try {
    const card = await savePersonCard(ctx, itemId, input);
    if (!card) return NextResponse.json({ ok: false, reason: "NOT_LINKED" }, { status: 404 });
    return NextResponse.json({ ok: true, card });
  } catch (error) {
    return accountingFailure(error);
  }
}
