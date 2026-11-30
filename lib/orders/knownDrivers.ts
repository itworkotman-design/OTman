export type KnownDriver = {
  id: string;
  name: string;
  aliases: readonly string[];
};

export const KNOWN_DRIVERS: readonly KnownDriver[] = [
  { id: "gints", name: "Gints", aliases: [] },
  { id: "matiss", name: "Matiss", aliases: [] },
  { id: "otto", name: "Otto", aliases: [] },
  { id: "ronalds", name: "Ronalds", aliases: [] },
  { id: "altin", name: "Altin", aliases: [] },
  { id: "arno", name: "Arno", aliases: [] },
  { id: "edijs", name: "Edijs", aliases: [] },
  { id: "gabriel", name: "Gabriel", aliases: ["Gbariel", "Gairl", "bGabtiel"] },
  { id: "learning-team", name: "Learning team", aliases: [] },
  { id: "maris", name: "Maris", aliases: [] },
  { id: "norsen", name: "Norsen", aliases: [] },
  { id: "marcis", name: "Marcis", aliases: [] },
  // Multi-word names/aliases stay whole even though a space otherwise splits
  // drivers ("Otto Gints" = Otto + Gints). Small typos are tolerated.
  { id: "vadims", name: "Vadims", aliases: ["Vadims Pjankovs", "Vadim", "Vadım"] },
  { id: "cucu", name: "Cucu", aliases: ["Cucu Tudorel"] },
  { id: "eduard", name: "Eduard", aliases: ["Eduard Zabolotnyi", "Edvard Zabolotnyi", "Edvard"] },
  { id: "konstantins", name: "Konstantins", aliases: ["Konstantins Mazeins", "Konstanstin", "Konstanti", "Konstatin"] },
  { id: "richards", name: "Richards", aliases: ["Richards Grislis"] },
  { id: "rais-team", name: "Rais team", aliases: [] },
  { id: "nordline", name: "Nordline AS", aliases: [] },
  { id: "stombergas", name: "Stombergas", aliases: ["Stombergas AS", "Stombergas Bil", "Stombergas Transport"] },
  // Spelling variants seen on prod orders (2026-11-30).
  { id: "andrei", name: "Andrei", aliases: ["Andreik", "Andrey"] },
  { id: "hasan", name: "Hasan", aliases: ["Has", "Hasans"] },
  { id: "ilgonis", name: "Ilgonis", aliases: ["Ilgon8s", "Ilgononis", "Ilginis"] },
  { id: "islam", name: "Islam", aliases: ["Islan", "Islams", "Islans"] },
  { id: "shoresh", name: "Shoresh", aliases: ["Shor", "Shores", "Shoreshh", "Shiresh"] },
  { id: "emils", name: "Emils", aliases: ["Emil"] },
  {
    id: "martins",
    name: "Martins",
    aliases: ["Martims", "Marrtins", "Mrtins", "Maetins", "Marfins", "Martons", "Martinjs", "Martuns"],
  },
  { id: "pajuris", name: "Pajuris", aliases: [] },
  { id: "ritvars", name: "Ritvars", aliases: ["Ritvar"] },
];

// Two drivers written with no separator at all. Keys are compared after
// normalizeDriverKey (lowercase, letters/digits only); values are driver ids.
export const RUN_TOGETHER_DRIVERS: Readonly<Record<string, readonly string[]>> = {
  ottopajuris: ["otto", "pajuris"],
  ottispajuris: ["otto", "pajuris"],
  gintsritvars: ["gints", "ritvars"],
};
