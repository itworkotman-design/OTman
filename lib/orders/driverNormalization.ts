import { NONE_FILTER_VALUE } from "@/lib/orders/archiveFilters";
import {
  KNOWN_DRIVERS,
  RUN_TOGETHER_DRIVERS,
  type KnownDriver,
} from "@/lib/orders/knownDrivers";

export type DriverFilterOption = {
  id: string;
  label: string;
};

function cleanDriverName(value: string | null | undefined): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

export function isNoDriverValue(value: string | null | undefined): boolean {
  const cleaned = cleanDriverName(value);
  return !cleaned || /^[-–—]+$/.test(cleaned) || /^0+$/.test(cleaned);
}

export function normalizeDriverKey(value: string | null | undefined): string {
  if (isNoDriverValue(value)) return "";

  return cleanDriverName(value)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("nb-NO")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function hasAtMostOneEdit(left: string, right: string): boolean {
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;

  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  let shorterIndex = 0;
  let longerIndex = 0;
  let edits = 0;

  while (shorterIndex < shorter.length && longerIndex < longer.length) {
    if (shorter[shorterIndex] === longer[longerIndex]) {
      shorterIndex += 1;
      longerIndex += 1;
      continue;
    }

    edits += 1;
    if (edits > 1) return false;

    if (shorter.length === longer.length) {
      shorterIndex += 1;
    }
    longerIndex += 1;
  }

  if (longerIndex < longer.length) edits += 1;
  return edits <= 1;
}

export function areDriverNamesEquivalent(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const leftKey = normalizeDriverKey(left);
  const rightKey = normalizeDriverKey(right);

  if (!leftKey || !rightKey) return !leftKey && !rightKey;
  if (leftKey === rightKey) return true;

  return (
    leftKey.length >= 5 &&
    rightKey.length >= 5 &&
    /^\p{L}+$/u.test(leftKey) &&
    /^\p{L}+$/u.test(rightKey) &&
    hasAtMostOneEdit(leftKey, rightKey)
  );
}

function formatUnknownDriverName(value: string): string {
  const cleaned = cleanDriverName(value);
  const isSingleCase =
    cleaned === cleaned.toLocaleLowerCase("nb-NO") ||
    cleaned === cleaned.toLocaleUpperCase("nb-NO");

  if (!isSingleCase) return cleaned;

  return cleaned
    .toLocaleLowerCase("nb-NO")
    .split(" ")
    .map((word) =>
      word ? `${word[0].toLocaleUpperCase("nb-NO")}${word.slice(1)}` : word,
    )
    .join(" ");
}

// Dispatchers separate drivers with anything: commas, slashes, hyphens, dots,
// underscores, plain spaces, or the words and/og/un. Single letters left over
// (initials like "Ronalds A H") are noise, not drivers.
const DRIVER_CONNECTOR_WORDS = new Set(["and", "og", "un"]);

function tokenizeDriverValue(value: string): string[] {
  return value
    .split(/[\s,/;+&._\-–—]+/u)
    .map(cleanDriverName)
    .filter(
      (token) =>
        !isNoDriverValue(token) &&
        !DRIVER_CONNECTOR_WORDS.has(token.toLocaleLowerCase("nb-NO")) &&
        normalizeDriverKey(token).length > 1,
    );
}

function editDistance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

type MultiWordCandidate = {
  driver: KnownDriver;
  key: string;
  wordCount: number;
};

// Known names/aliases containing a space ("Rais team", "Vadims Pjankovs").
// They're matched on the whole word window before falling back to splitting.
const MULTI_WORD_CANDIDATES: MultiWordCandidate[] = KNOWN_DRIVERS.flatMap(
  (driver) =>
    [driver.name, ...driver.aliases]
      .map(cleanDriverName)
      .filter((candidate) => candidate.includes(" "))
      .map((candidate) => ({
        driver,
        key: normalizeDriverKey(candidate),
        wordCount: candidate.split(" ").length,
      })),
);

function isCloseMultiWordKey(windowKey: string, candidateKey: string): boolean {
  if (windowKey === candidateKey) return true;
  if (!/^\p{L}+$/u.test(windowKey) || !/^\p{L}+$/u.test(candidateKey)) {
    return false;
  }
  const shortest = Math.min(windowKey.length, candidateKey.length);
  const allowedEdits = shortest >= 10 ? 2 : shortest >= 5 ? 1 : 0;
  return editDistance(windowKey, candidateKey) <= allowedEdits;
}

function findMultiWordDriver(words: string[]): KnownDriver | null {
  const windowKey = normalizeDriverKey(words.join(" "));
  return (
    MULTI_WORD_CANDIDATES.find(
      (candidate) =>
        candidate.wordCount === words.length &&
        isCloseMultiWordKey(windowKey, candidate.key),
    )?.driver ?? null
  );
}

function getExactKnownDriver(value: string): KnownDriver | null {
  const key = normalizeDriverKey(value);

  return KNOWN_DRIVERS.find((driver) =>
    [driver.id, driver.name, ...driver.aliases].some(
      (candidate) => normalizeDriverKey(candidate) === key,
    ),
  ) ?? null;
}

function getKnownDriver(value: string): KnownDriver | null {
  const exactMatch = getExactKnownDriver(value);
  if (exactMatch) return exactMatch;

  const valueKey = normalizeDriverKey(value);
  const fuzzyMatches = KNOWN_DRIVERS.filter((driver) =>
    [driver.name, ...driver.aliases].some((candidate) => {
      const candidateKey = normalizeDriverKey(candidate);
      return (
        /^\p{L}+$/u.test(valueKey) &&
        /^\p{L}+$/u.test(candidateKey) &&
        hasAtMostOneEdit(valueKey, candidateKey)
      );
    }),
  );

  return fuzzyMatches.length === 1 ? fuzzyMatches[0] : null;
}

type ResolvedDriverPart = {
  knownDriver: KnownDriver | null;
  label: string;
};

function resolveDriverParts(value: string | null | undefined): ResolvedDriverPart[] {
  if (isNoDriverValue(value)) return [];

  const tokens = tokenizeDriverValue(value ?? "");
  const maxWindow = Math.max(1, ...MULTI_WORD_CANDIDATES.map((c) => c.wordCount));
  const resolved: ResolvedDriverPart[] = [];

  for (let index = 0; index < tokens.length; ) {
    let matched = false;
    for (
      let size = Math.min(maxWindow, tokens.length - index);
      size >= 2;
      size -= 1
    ) {
      const knownDriver = findMultiWordDriver(tokens.slice(index, index + size));
      if (knownDriver) {
        resolved.push({ knownDriver, label: knownDriver.name });
        index += size;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const runTogetherIds = RUN_TOGETHER_DRIVERS[normalizeDriverKey(tokens[index])];
    const runTogetherDrivers = runTogetherIds
      ?.map((id) => KNOWN_DRIVERS.find((driver) => driver.id === id))
      .filter((driver): driver is KnownDriver => Boolean(driver));
    if (runTogetherDrivers && runTogetherDrivers.length > 0) {
      for (const knownDriver of runTogetherDrivers) {
        resolved.push({ knownDriver, label: knownDriver.name });
      }
      index += 1;
      continue;
    }

    const knownDriver = getKnownDriver(tokens[index]);
    resolved.push({
      knownDriver,
      label: knownDriver?.name ?? formatUnknownDriverName(tokens[index]),
    });
    index += 1;
  }

  return resolved.filter(
    (part, index) =>
      resolved.findIndex((candidate) =>
        part.knownDriver && candidate.knownDriver
          ? candidate.knownDriver.id === part.knownDriver.id
          : normalizeDriverKey(candidate.label) === normalizeDriverKey(part.label),
      ) === index,
  );
}

export function getKnownDriverFilterOptions(): DriverFilterOption[] {
  return KNOWN_DRIVERS.map((driver) => ({
    id: driver.id,
    label: driver.name,
  }));
}

// Builds the driver filter from the drivers actually written on orders.
// Spelling variants collapse into the known driver; names outside the known
// list are kept with their label as id, which matchesDriverFilter accepts.
export function getDriverFilterOptions(
  values: Array<string | null | undefined>,
): DriverFilterOption[] {
  const options: DriverFilterOption[] = [];

  for (const value of values) {
    for (const part of resolveDriverParts(value)) {
      const option = part.knownDriver
        ? { id: part.knownDriver.id, label: part.knownDriver.name }
        : { id: part.label, label: part.label };

      const exists = options.some((existing) =>
        part.knownDriver
          ? existing.id === option.id
          : areDriverNamesEquivalent(existing.label, option.label),
      );

      if (!exists) options.push(option);
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "nb-NO"),
  );
}

export function matchesDriverFilter(
  value: string | null | undefined,
  filterValue: string | null | undefined,
): boolean {
  if (!filterValue) return true;
  if (filterValue === NONE_FILTER_VALUE) return isNoDriverValue(value);

  const selectedDriver = getExactKnownDriver(filterValue);
  if (!selectedDriver) {
    return resolveDriverParts(value).some((part) =>
      areDriverNamesEquivalent(part.label, filterValue),
    );
  }

  return resolveDriverParts(value).some(
    (part) => part.knownDriver?.id === selectedDriver.id,
  );
}

// Multi-driver archive filter: each picked driver narrows the result, so the
// order must have every one of them (Arnis → all Arnis orders; Arnis + Gints →
// only orders with both). "No driver" is its own exclusive choice.
export function matchesDriverFilters(
  value: string | null | undefined,
  filterValues: readonly string[],
): boolean {
  const picked = filterValues.filter(Boolean);
  if (picked.length === 0) return true;
  if (picked.includes(NONE_FILTER_VALUE)) return isNoDriverValue(value);

  return picked.every((filterValue) => matchesDriverFilter(value, filterValue));
}

export function getDriverDisplayLabel(
  value: string | null | undefined,
  noDriverLabel = "No driver",
): string {
  const parts = resolveDriverParts(value);
  return parts.length > 0
    ? parts.map((part) => part.label).join(", ")
    : noDriverLabel;
}
