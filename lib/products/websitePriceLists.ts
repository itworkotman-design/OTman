// A price list is a public-website one when its name contains "Website" (any
// case) — the convention the website catalog seeds follow ("Website — Parcel/
// Pallet" …) and that the edit-prices page already relied on for the English
// description column. The editor also uses it to group these apart from the
// booking price lists.
export function isWebsitePriceList(name: string | null | undefined): boolean {
  return (name ?? "").toLowerCase().includes("website");
}

// Price lists to offer in a picker (create-order price list select, user
// settings): website lists are reserved for the website user that homepage
// orders book through, so they're hidden unless already assigned — i.e. they
// only show up when editing that website user.
export function pickerPriceLists<T extends { id: string; name: string }>(
  priceLists: T[],
  assignedIds: readonly string[],
): T[] {
  const assigned = new Set(assignedIds);
  return priceLists.filter(
    (list) => !isWebsitePriceList(list.name) || assigned.has(list.id),
  );
}

export function splitWebsitePriceLists<T extends { name: string }>(priceLists: T[]) {
  return {
    regular: priceLists.filter((list) => !isWebsitePriceList(list.name)),
    website: priceLists.filter((list) => isWebsitePriceList(list.name)),
  };
}
