import { Prisma, type PrismaClient } from "@prisma/client";
import { createOrderNotification } from "@/lib/orders/orderNotifications";
import { parseServiceBookingDetails, SERVICE_ORDER_KIND } from "@/lib/orders/serviceBookingDetails";
import { serviceQuoteOptionCode } from "@/lib/orders/serviceOrderCalculator";

type PrismaLike = PrismaClient | Prisma.TransactionClient;

// Catalog options that mean a rørlegger (plumber) has to go out. Checked
// against every price list on prod (2026-11-30):
// - ANDRE "Snekker/ Rørlegger" (Andre produkter + Ettermontering, in
//   Hvitevarer prisliste and Hvitevarer bedrift). It is one option for both
//   carpenter and plumber, so a carpenter-only job also gets the alert.
// - Side-by-side installs with an approved water connection: INSSBS2 on the
//   old catalog, SIDE_BY_SIDE_FRIDGE_APPR_WATER on the website catalog.
// Each maps to the name shown when the saved line only has the catalog's
// placeholder label ("Option:" — what most prod order lines store).
const PLUMBER_OPTION_NAMES: Record<string, string> = {
  ANDRE: "Snekker/ Rørlegger",
  INSSBS2: "Montering av SBS til godkjent vanntilkobling",
  SIDE_BY_SIDE_FRIDGE_APPR_WATER: "Montering – med godkjent vanntilkobling",
};

function plumberOptionLabel(optionCode: string, optionLabel: string | null): string {
  const label = optionLabel?.trim() ?? "";
  return !label || /^option:?$/i.test(label) ? PLUMBER_OPTION_NAMES[optionCode] : label;
}

// "Rørlegger" in the homepage Services flow and the /tjenester form
// (lib/content/TjenesterContent.ts jobTypeOptions).
export const PLUMBER_SERVICE_CODE = "option-3";
const PLUMBER_SERVICE_LINE = "Service request: Rørlegger";

type PlumberItem = { optionCode: string | null; optionLabel: string | null; productName: string | null };

// What on the order needs a plumber, one line each (deduplicated); empty
// when nothing does.
export function findPlumberWork(input: { items: PlumberItem[]; serviceCodes?: string[] }): string[] {
  const work = new Set<string>();

  for (const item of input.items) {
    if (item.optionCode === serviceQuoteOptionCode(PLUMBER_SERVICE_CODE)) {
      work.add(PLUMBER_SERVICE_LINE);
    } else if (item.optionCode && item.optionCode in PLUMBER_OPTION_NAMES) {
      const label = plumberOptionLabel(item.optionCode, item.optionLabel);
      work.add(item.productName?.trim() ? `${item.productName.trim()}: ${label}` : label);
    }
  }

  if (input.serviceCodes?.includes(PLUMBER_SERVICE_CODE)) work.add(PLUMBER_SERVICE_LINE);

  return [...work];
}

export function buildPlumberAlert(work: string[]) {
  return {
    title: "Rørlegger ordered",
    message: ["This order includes plumber work:", ...work.map((line) => `- ${line}`), "Book a rørlegger for the job."].join("\n"),
    payload: {
      kind: "PLUMBER_REQUESTED" as const,
      work,
    },
  };
}

async function hasPlumberAlertEverExisted(prisma: PrismaLike, input: { orderId: string; companyId: string }) {
  const existing = await prisma.orderNotification.findMany({
    where: { orderId: input.orderId, companyId: input.companyId, type: "MANUAL_REVIEW" },
    select: { id: true, payload: true },
  });

  return existing.some(
    (notification) =>
      !!notification.payload &&
      typeof notification.payload === "object" &&
      !Array.isArray(notification.payload) &&
      (notification.payload as { kind?: unknown }).kind === "PLUMBER_REQUESTED",
  );
}

// Reads the order's saved lines (and, for a homepage service request, its
// stored services), so call it after the order's items are written. Creates
// the alert once per order, ever, like the other manual-review alerts.
// `serviceCodes` is for callers whose services aren't stored on the order
// (the old /tjenester form, app/api/public/manpower).
export async function createPlumberAlert(
  prisma: PrismaLike,
  input: { orderId: string; companyId: string; serviceCodes?: string[] },
) {
  const [items, order] = await Promise.all([
    prisma.orderItem.findMany({
      where: { orderId: input.orderId },
      select: { optionCode: true, optionLabel: true, productName: true },
    }),
    prisma.order.findUnique({
      where: { id: input.orderId },
      select: { websiteOrderKind: true, websiteBookingDetails: true },
    }),
  ]);

  const storedServiceCodes =
    order?.websiteOrderKind === SERVICE_ORDER_KIND
      ? (parseServiceBookingDetails(order.websiteBookingDetails)?.services.map((service) => service.serviceCode) ?? [])
      : [];

  const work = findPlumberWork({ items, serviceCodes: [...storedServiceCodes, ...(input.serviceCodes ?? [])] });
  if (work.length === 0) return null;

  if (await hasPlumberAlertEverExisted(prisma, input)) return null;

  const alert = buildPlumberAlert(work);

  return createOrderNotification(prisma, {
    orderId: input.orderId,
    companyId: input.companyId,
    type: "MANUAL_REVIEW",
    title: alert.title,
    message: alert.message,
    payload: alert.payload as unknown as Prisma.InputJsonValue,
  });
}
