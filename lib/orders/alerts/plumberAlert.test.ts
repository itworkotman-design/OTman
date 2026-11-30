import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { buildPlumberAlert, createPlumberAlert, findPlumberWork } from "./plumberAlert";

describe("findPlumberWork", () => {
  it("flags the Snekker/Rørlegger option (ANDRE)", () => {
    const work = findPlumberWork({
      items: [{ optionCode: "ANDRE", optionLabel: "Snekker/ Rørlegger", productName: "Ettermontering" }],
    });

    expect(work).toEqual(["Ettermontering: Snekker/ Rørlegger"]);
  });

  it("flags side-by-side installs with a water connection, on both catalogs", () => {
    const work = findPlumberWork({
      items: [
        { optionCode: "INSSBS2", optionLabel: "Montering av SBS til godkjent vanntilkobling", productName: "Side by side" },
        {
          optionCode: "SIDE_BY_SIDE_FRIDGE_APPR_WATER",
          optionLabel: "Install – with approved water connection",
          productName: "Side-by-side refrigerator",
        },
      ],
    });

    expect(work).toHaveLength(2);
  });

  it("names the work when the saved label is the catalog's placeholder", () => {
    const work = findPlumberWork({
      items: [
        { optionCode: "ANDRE", optionLabel: "Option:", productName: "Ettermontering" },
        { optionCode: "INSSBS2", optionLabel: "Option", productName: "Side by side" },
        { optionCode: "SIDE_BY_SIDE_FRIDGE_APPR_WATER", optionLabel: null, productName: "Side-by-side refrigerator" },
      ],
    });

    expect(work).toEqual([
      "Ettermontering: Snekker/ Rørlegger",
      "Side by side: Montering av SBS til godkjent vanntilkobling",
      "Side-by-side refrigerator: Montering – med godkjent vanntilkobling",
    ]);
  });

  it("ignores options that need no plumber", () => {
    const work = findPlumberWork({
      items: [
        { optionCode: "INSSBS1", optionLabel: "Montering av SBS uten vanntilkobling", productName: "Side by side" },
        { optionCode: "SIDE_BY_SIDE_FRIDGE_NO_WATER", optionLabel: null, productName: "Side-by-side refrigerator" },
        { optionCode: "TIMEMONT4", optionLabel: "Andre snekkerarbeider", productName: "Monteringstjenester" },
        { optionCode: null, optionLabel: null, productName: "Pall" },
      ],
    });

    expect(work).toEqual([]);
  });

  it("flags a homepage Rørlegger service request, from the request or its quote line", () => {
    expect(findPlumberWork({ items: [], serviceCodes: ["option-1", "option-3"] })).toEqual(["Service request: Rørlegger"]);
    expect(findPlumberWork({ items: [{ optionCode: "QUOTE:option-3", optionLabel: "Plumber", productName: null }] })).toEqual([
      "Service request: Rørlegger",
    ]);
    expect(findPlumberWork({ items: [], serviceCodes: ["option-2"] })).toEqual([]);
  });

  it("lists the same work once", () => {
    const item = { optionCode: "ANDRE", optionLabel: "Snekker/ Rørlegger", productName: "Andre produkter" };
    expect(findPlumberWork({ items: [item, item], serviceCodes: ["option-3"] })).toHaveLength(2);
  });
});

describe("buildPlumberAlert", () => {
  it("lists what was ordered", () => {
    const alert = buildPlumberAlert(["Ettermontering: Snekker/ Rørlegger"]);

    expect(alert.title).toBe("Rørlegger ordered");
    expect(alert.message).toContain("Ettermontering: Snekker/ Rørlegger");
    expect(alert.payload).toEqual({ kind: "PLUMBER_REQUESTED", work: ["Ettermontering: Snekker/ Rørlegger"] });
  });
});

function fakePrisma(input: {
  items?: { optionCode: string | null; optionLabel: string | null; productName: string | null }[];
  order?: { websiteOrderKind: string | null; websiteBookingDetails: unknown };
  existingPayloads?: unknown[];
}) {
  const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "n1", createdAt: new Date(), ...data }));
  const prisma = {
    orderItem: { findMany: vi.fn(async () => input.items ?? []) },
    order: {
      findUnique: vi.fn(async () => input.order ?? { websiteOrderKind: null, websiteBookingDetails: null }),
      update: vi.fn(async () => ({})),
    },
    orderNotification: {
      findMany: vi.fn(async () => (input.existingPayloads ?? []).map((payload, i) => ({ id: `old${i}`, payload }))),
      count: vi.fn(async () => 1),
      create,
    },
  };
  return { prisma: prisma as unknown as PrismaClient, create };
}

describe("createPlumberAlert", () => {
  it("creates a manual-review alert from the order's saved lines", async () => {
    const { prisma, create } = fakePrisma({
      items: [{ optionCode: "ANDRE", optionLabel: "Snekker/ Rørlegger", productName: "Andre produkter" }],
    });

    const result = await createPlumberAlert(prisma, { orderId: "o1", companyId: "c1" });

    expect(result).not.toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].data).toMatchObject({ orderId: "o1", companyId: "c1", type: "MANUAL_REVIEW", title: "Rørlegger ordered" });
  });

  it("reads the services of a homepage service request", async () => {
    const { prisma, create } = fakePrisma({
      order: {
        websiteOrderKind: "SERVICE",
        websiteBookingDetails: {
          version: 2,
          customerType: "private",
          services: [{ serviceCode: "option-3", customService: "", jobDescription: "Leaking tap" }],
        },
      },
    });

    await createPlumberAlert(prisma, { orderId: "o1", companyId: "c1" });

    expect(create).toHaveBeenCalledTimes(1);
  });

  it("uses service codes passed by the caller (the old /tjenester form)", async () => {
    const { prisma, create } = fakePrisma({});

    await createPlumberAlert(prisma, { orderId: "o1", companyId: "c1", serviceCodes: ["option-3"] });

    expect(create).toHaveBeenCalledTimes(1);
  });

  it("does nothing without plumber work", async () => {
    const { prisma, create } = fakePrisma({ items: [{ optionCode: "TIME1", optionLabel: "1 mann", productName: "Timepris" }] });

    expect(await createPlumberAlert(prisma, { orderId: "o1", companyId: "c1" })).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("never creates a second one, even after the first was resolved", async () => {
    const { prisma, create } = fakePrisma({
      items: [{ optionCode: "ANDRE", optionLabel: "Snekker/ Rørlegger", productName: "Andre produkter" }],
      existingPayloads: [{ kind: "EXTRA_PICKUP" }, { kind: "PLUMBER_REQUESTED", work: [] }],
    });

    expect(await createPlumberAlert(prisma, { orderId: "o1", companyId: "c1" })).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});
