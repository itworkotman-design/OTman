import { describe, expect, it } from "vitest";
import {
  areDriverNamesEquivalent,
  getDriverDisplayLabel,
  getDriverFilterOptions,
  getKnownDriverFilterOptions,
  isNoDriverValue,
  matchesDriverFilter,
  matchesDriverFilters,
} from "@/lib/orders/driverNormalization";
import { NONE_FILTER_VALUE } from "@/lib/orders/archiveFilters";

describe("matchesDriverFilters", () => {
  it("matches everything when no driver is picked", () => {
    expect(matchesDriverFilters("Gints", [])).toBe(true);
    expect(matchesDriverFilters("", [])).toBe(true);
  });

  it("with one driver, matches every order that driver is on, alone or with others", () => {
    expect(matchesDriverFilters("Ronalds", ["ronalds"])).toBe(true);
    expect(matchesDriverFilters("Ronalds, Gints", ["ronalds"])).toBe(true);
    expect(matchesDriverFilters("Gints", ["ronalds"])).toBe(false);
  });

  it("with several drivers, matches only orders that have all of them", () => {
    expect(matchesDriverFilters("Ronalds / gints", ["ronalds", "gints"])).toBe(true);
    expect(matchesDriverFilters("Ronalds, Gints, Otto", ["ronalds", "gints"])).toBe(true);
    expect(matchesDriverFilters("Ronalds", ["ronalds", "gints"])).toBe(false);
    expect(matchesDriverFilters("Gints", ["ronalds", "gints"])).toBe(false);
  });

  it("works for drivers outside the known list too", () => {
    expect(matchesDriverFilters("Arnis, Gints", ["Arnis", "gints"])).toBe(true);
    expect(matchesDriverFilters("Gints", ["Arnis", "gints"])).toBe(false);
  });

  it("treats the no-driver option as its own filter", () => {
    expect(matchesDriverFilters("-", [NONE_FILTER_VALUE])).toBe(true);
    expect(matchesDriverFilters("Gints", [NONE_FILTER_VALUE])).toBe(false);
  });
});

describe("driver normalization", () => {
  it("returns the configured driver list", () => {
    expect(getKnownDriverFilterOptions()).toEqual([
      { id: "gints", label: "Gints" },
      { id: "matiss", label: "Matiss" },
      { id: "otto", label: "Otto" },
      { id: "ronalds", label: "Ronalds" },
      { id: "altin", label: "Altin" },
      { id: "arno", label: "Arno" },
      { id: "edijs", label: "Edijs" },
      { id: "gabriel", label: "Gabriel" },
      { id: "learning-team", label: "Learning team" },
      { id: "maris", label: "Maris" },
      { id: "norsen", label: "Norsen" },
      { id: "marcis", label: "Marcis" },
      { id: "vadims", label: "Vadims" },
      { id: "cucu", label: "Cucu" },
      { id: "eduard", label: "Eduard" },
      { id: "konstantins", label: "Konstantins" },
      { id: "richards", label: "Richards" },
      { id: "rais-team", label: "Rais team" },
      { id: "nordline", label: "Nordline AS" },
      { id: "stombergas", label: "Stombergas" },
      { id: "andrei", label: "Andrei" },
      { id: "hasan", label: "Hasan" },
      { id: "ilgonis", label: "Ilgonis" },
      { id: "islam", label: "Islam" },
      { id: "shoresh", label: "Shoresh" },
      { id: "emils", label: "Emils" },
      { id: "martins", label: "Martins" },
      { id: "pajuris", label: "Pajuris" },
      { id: "ritvars", label: "Ritvars" },
    ]);
  });

  it("normalizes casing and a unique one-character spelling error", () => {
    expect(areDriverNamesEquivalent("Ronalds", "ronallds")).toBe(true);
    expect(getDriverDisplayLabel("ronalds")).toBe("Ronalds");
    expect(getDriverDisplayLabel("ronallds")).toBe("Ronalds");
    expect(matchesDriverFilter("ronallds", "ronalds")).toBe(true);
  });

  it("normalizes comma and slash separated multi-driver values", () => {
    expect(getDriverDisplayLabel("-otto, edijs")).toBe("Otto, Edijs");
    expect(getDriverDisplayLabel("-otto/ edijs")).toBe("Otto, Edijs");
    expect(matchesDriverFilter("-otto/ edijs", "otto")).toBe(true);
    expect(matchesDriverFilter("-otto/ edijs", "edijs")).toBe(true);
    expect(matchesDriverFilter("-otto/ edijs", "gints")).toBe(false);
  });

  it("maps blank, zero, and dash values to no driver", () => {
    expect(["", "   ", "0", "-", "—"].every(isNoDriverValue)).toBe(true);
    expect(matchesDriverFilter("0", "__none__")).toBe(true);
    expect(getDriverDisplayLabel("-")).toBe("No driver");
  });

  it("preserves unknown names without adding them to the configured options", () => {
    expect(getDriverDisplayLabel("new-DRIVER")).toBe("New, Driver");
    expect(getDriverDisplayLabel("Panagiotis")).toBe("Panagiotis");
    expect(getKnownDriverFilterOptions()).not.toContainEqual({
      id: "Panagiotis",
      label: "Panagiotis",
    });
  });

  it("splits drivers separated only by spaces, hyphens, dots, underscores or 'un'", () => {
    expect(getDriverDisplayLabel("Otto Gints")).toBe("Otto, Gints");
    expect(getDriverDisplayLabel("Otto Gabriels Edijs")).toBe("Otto, Gabriel, Edijs");
    expect(getDriverDisplayLabel("Otto Matīss")).toBe("Otto, Matiss");
    expect(getDriverDisplayLabel("Edijs-matiss")).toBe("Edijs, Matiss");
    expect(getDriverDisplayLabel("Gints - Otto")).toBe("Gints, Otto");
    expect(getDriverDisplayLabel("-marcis. sami.")).toBe("Marcis, Sami");
    expect(getDriverDisplayLabel("Arnis_Hasan")).toBe("Arnis, Hasan");
    expect(getDriverDisplayLabel("-gints un ritvars")).toBe("Gints, Ritvars");
    expect(getDriverDisplayLabel("-evaldas -arunas")).toBe("Evaldas, Arunas");
    expect(matchesDriverFilter("-Arnis Gints", "Arnis")).toBe(true);
    expect(matchesDriverFilter("-Arnis Gints", "gints")).toBe(true);
  });

  it("drops single-letter leftovers like initials", () => {
    expect(getDriverDisplayLabel("-Ronalds A H")).toBe("Ronalds");
    expect(getDriverDisplayLabel("AB X. GINTS")).toBe("Ab, Gints");
  });

  it("keeps known full names, teams and companies whole, tolerating typos", () => {
    expect(getDriverDisplayLabel("-Vadims Pjankovs")).toBe("Vadims");
    expect(getDriverDisplayLabel("Vadims and Arno")).toBe("Vadims, Arno");
    expect(getDriverDisplayLabel("Cucu Tudorel")).toBe("Cucu");
    expect(getDriverDisplayLabel("-eduard zabolotniu")).toBe("Eduard");
    expect(getDriverDisplayLabel("-edvard zabolotni")).toBe("Eduard");
    expect(getDriverDisplayLabel("Konstantins Mazeins")).toBe("Konstantins");
    expect(getDriverDisplayLabel("Richards grislis")).toBe("Richards");
    expect(getDriverDisplayLabel("-Rais. team.")).toBe("Rais team");
    expect(getDriverDisplayLabel("Raris team")).toBe("Rais team");
    expect(getDriverDisplayLabel("Rais tea")).toBe("Rais team");
    expect(getDriverDisplayLabel("Learning team")).toBe("Learning team");
    expect(getDriverDisplayLabel("Nordline AS")).toBe("Nordline AS");
    expect(getDriverDisplayLabel("Arunas-STOMBERGAS TRANSPORT")).toBe("Arunas, Stombergas");
    expect(getDriverDisplayLabel("Stombergas Bil")).toBe("Stombergas");
  });

  it("does not fuzzy-match short arbitrary names or numbered labels", () => {
    expect(areDriverNamesEquivalent("Bo", "Jo")).toBe(false);
    expect(areDriverNamesEquivalent("Driver 1", "Driver 2")).toBe(false);
  });
});

describe("known drivers added from prod spellings", () => {
  it.each([
    ["Andreik", "Andrei"],
    ["is Andrey", "Andrei"],
    ["Has", "Hasan"],
    ["Hasans", "Hasan"],
    ["Ilgon8s", "Ilgonis"],
    ["Ilgononis", "Ilgonis"],
    ["Islan", "Islam"],
    ["Islams", "Islam"],
    ["Shor", "Shoresh"],
    ["Shoreshh", "Shoresh"],
    ["Shiresh", "Shoresh"],
    ["Emil", "Emils"],
    ["Martims", "Martins"],
    ["Marrtins", "Martins"],
    ["Mrtins", "Martins"],
    ["Martiņš", "Martins"],
    ["Martuns", "Martins"],
    ["Gbariel", "Gabriel"],
    ["Gairl", "Gabriel"],
    ["bGabtiel", "Gabriel"],
    ["Konstanstin", "Konstantins"],
    ["Konstanti", "Konstantins"],
    ["Konstatin", "Konstantins"],
    ["Vadım", "Vadims"],
    ["andrei Vadim", "Andrei, Vadims"],
    ["Pajuris", "Pajuris"],
    ["Ritvars", "Ritvars"],
  ])("%s → %s", (raw, expected) => {
    expect(getDriverDisplayLabel(raw).replace(/^Is, /, "")).toBe(expected);
  });

  it("keeps Pajuris a separate person from Otto", () => {
    expect(getDriverDisplayLabel("Otto Pajuris")).toBe("Otto, Pajuris");
  });

  it("splits run-together names into both drivers", () => {
    expect(getDriverDisplayLabel("Ottopajuris")).toBe("Otto, Pajuris");
    expect(getDriverDisplayLabel("Ottispajuris")).toBe("Otto, Pajuris");
    expect(getDriverDisplayLabel("-GintsRitvars")).toBe("Gints, Ritvars");
    expect(matchesDriverFilters("Ottispajuris", ["otto", "pajuris"])).toBe(true);
  });
});

describe("getDriverFilterOptions", () => {
  it("lists only drivers that appear on orders, merging spellings into known drivers", () => {
    expect(getDriverFilterOptions(["otto", "Otto ", "ronallds", null])).toEqual([
      { id: "otto", label: "Otto" },
      { id: "ronalds", label: "Ronalds" },
    ]);
  });

  it("splits multi-driver values into separate drivers", () => {
    expect(getDriverFilterOptions(["-otto/ edijs", "Gints, Otto"])).toEqual([
      { id: "edijs", label: "Edijs" },
      { id: "gints", label: "Gints" },
      { id: "otto", label: "Otto" },
    ]);
  });

  it("includes drivers that are not in the known list once, filterable by their label", () => {
    const options = getDriverFilterOptions(["kari", "Kari", "Otto"]);

    expect(options).toEqual([
      { id: "Kari", label: "Kari" },
      { id: "otto", label: "Otto" },
    ]);
    expect(matchesDriverFilter("kari", options[0].id)).toBe(true);
    expect(matchesDriverFilter("Otto", options[0].id)).toBe(false);
  });

  it("lists one entry per person for space-separated values", () => {
    expect(
      getDriverFilterOptions(["Otto Gints", "-Arnis Gints", "-Vadims Pjankovs", "Rais team"]).map(
        (option) => option.label,
      ),
    ).toEqual(["Arnis", "Gints", "Otto", "Rais team", "Vadims"]);
  });

  it("ignores blank, zero and dash values", () => {
    expect(getDriverFilterOptions(["", "0", "-", "  "])).toEqual([]);
  });
});
