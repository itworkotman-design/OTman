"use client";

import { calculatorDraftBody } from "@/lib/orders/websiteOrderCalculator";
import type { PriceChangeRow } from "@/lib/booking/pricing/priceChanges";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DatePicker } from "@otman/ui";
import type { CatalogProduct, SavedProductCard } from "@/app/_components/Dahsboard/booking/create/_types/productCard";
import AddressAutocompleteInput from "@/app/_components/Dahsboard/booking/create/AddressAutocompleteInput";
import { BuildingIcon, HomeIcon, PlusIcon, SearchIcon, StorefrontIcon, TruckIcon } from "@/app/_components/Dahsboard/booking/create/fieldIcons";
import { SectionHeader, WhiteGoodsProductCard } from "@/app/_components/site/BookingModal/whiteGoods/WhiteGoodsProductCard";
import { SizeBracketPicker } from "@/app/_components/site/BookingModal/whiteGoods/SizeBracketPicker";
import { productLabel } from "@/app/_components/site/BookingModal/whiteGoods/WhiteGoodsProductGrid";
import { getCalculatorProductName } from "@/app/_components/site/BookingModal/whiteGoods/productDisplayName";
import { previewCardDeliveryOptions } from "@/app/_components/site/BookingModal/whiteGoods/deliveryPricePreview";
import {
  applyItemName,
  applySizeBracketSelection,
  applySizeDimension,
  getSelectedSizeOptionIds,
  getSizeDimensions,
} from "@/app/_components/site/BookingModal/whiteGoods/sizeBracketSelection";
import { bookingText, type BookingUiLocale } from "@/lib/booking/bookingUiText";
import { isSizePricedProduct } from "@/lib/booking/pricing/sizeBrackets";
import {
  PRESET_TIME_WINDOWS,
  buildTimeWindowValue,
  isTimeWindowComplete,
  parseTimeWindowValue,
  type PresetTimeWindow,
} from "@/lib/booking/timeWindows";
import { findCardsWithoutPickup } from "@/lib/orders/pickupAssignment";
import type { AdminOrderDetails } from "@/lib/orders/websiteOrderDetailsEdit";
import type { BookingPickupSource } from "@/lib/orders/websiteBookingDetails";
import type { OrderPaymentComparison } from "@/lib/orders/paidOrderSnapshot";
import type { WebsiteOrderCalculatorView, WebsiteOrderPricingDraft } from "@/lib/orders/websiteOrderCalculator";
import WebsiteOrderPaymentSummary from "./WebsiteOrderPaymentSummary";
import WebsiteOrderCalculator from "./WebsiteOrderCalculator";
import { CardHeading, ChoiceButton, SkipCustomerEmailCheckbox, customerEmailNote } from "./EditTabParts";
import {
  addProductToOrder,
  addStop,
  editorBlockers,
  pickupFieldsFor,
  removeCardFromOrder,
  removeStop,
  stopsForSave,
  stopsFromDetails,
  stopsWithoutProducts,
  toggleCardOnStop,
  type EditorBlocker,
  type EditorStop,
} from "./websiteOrderEditorState";
import type { AdjustmentLine } from "@/lib/booking/pricing/adjustmentLines";

type Props = {
  orderId: string;
  // The calculator's stored adjustment lines (from the modal's order).
  adjustmentLines?: AdjustmentLine[];
  locale: BookingUiLocale;
  // After a successful save — the modal reloads the order and goes back to Overview.
  onSaved: (message: string) => void;
  onCancel: () => void;
  // Tells the modal whether there are unsaved edits (to confirm before leaving).
  onDirtyChange: (dirty: boolean) => void;
  // Shown left of Save in the same row (the modal's "Delete order"), as on the Overview.
  besideSave?: ReactNode;
  // The order's saved total and its total at today's catalog prices: the
  // calculator offers "Use new price" when they differ, as on the Overview.
  storedTotal: number;
  currentPricesTotal: number | null;
  priceChanges?: PriceChangeRow[];
  savedPricesIncomplete?: string[];
};

type Category = { code: string; labelEn: string; labelNo: string; productIds: string[] };
type Details = Omit<AdminOrderDetails, "pickups" | "drivingDistanceOverride">;
type CalculatorAdjustments = WebsiteOrderPricingDraft["adjustments"];

const NO_ADJUSTMENTS: CalculatorAdjustments = { rabatt: "", leggTil: "", subcontractorMinus: "", subcontractorPlus: "" };

const PREVIEW_DELAY_MS = 800;
const SOURCES: BookingPickupSource[] = ["store", "private", "business"];
const SOURCE_ICONS: Record<BookingPickupSource, ReactNode> = {
  store: <StorefrontIcon />,
  private: <HomeIcon />,
  business: <BuildingIcon />,
};

// The admin's own editor for a homepage order, inside WebsiteOrderModal's
// "Edit order" tab: dashboard-style fields, the website's product cards (same
// rules as the customer's booking flow) and pickup addresses that each list the
// products collected there. Priced and saved through
// /api/orders/[orderId]/website-items, like before.
export default function WebsiteOrderEditTab({
  orderId,
  adjustmentLines,
  locale,
  onSaved,
  onCancel,
  onDirtyChange,
  besideSave,
  storedTotal,
  currentPricesTotal,
  priceChanges = [],
  savedPricesIncomplete = [],
}: Props) {
  const t = (en: string, no: string) => (locale === "nb" ? no : en);
  const cardLocale = locale === "nb" ? "no" : "en";

  const [loadError, setLoadError] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cards, setCards] = useState<SavedProductCard[]>([]);
  const [stops, setStops] = useState<EditorStop[]>([]);
  const [details, setDetails] = useState<Details | null>(null);
  // Set while "Custom time" is chosen: its from/to, kept even while half-filled
  // (a stored "12:00-" can't be read back as a custom range).
  const [customTime, setCustomTime] = useState<{ from: string; to: string } | null>(null);
  const [initialKey, setInitialKey] = useState<string | null>(null);
  // The order's own products open collapsed; ones added here open expanded.
  const [collapsedCardIds, setCollapsedCardIds] = useState<Set<number>>(() => new Set());

  const [preview, setPreview] = useState<{ comparison: OrderPaymentComparison; calculator: WebsiteOrderCalculatorView } | null>(null);
  // The order as first priced: the calculator's baseline for its own choices.
  const [firstCalculator, setFirstCalculator] = useState<WebsiteOrderCalculatorView | null>(null);
  // Discount / extra / partner minus-plus as stored, and the calculator's unsaved changes to them.
  const [adjustments, setAdjustments] = useState<CalculatorAdjustments>(NO_ADJUSTMENTS);
  const [pricingDraft, setPricingDraft] = useState<WebsiteOrderPricingDraft | null>(null);
  // "Use new price": this save prices the order with today's catalog.
  const [useNewPrices, setUseNewPrices] = useState(false);
  // The server refused the edit's price: the order was saved with older prices.
  const [pricesOutdated, setPricesOutdated] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // "Don't email the customer about this change" (SkipCustomerEmailCheckbox).
  const [skipCustomerEmail, setSkipCustomerEmail] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const previewSeq = useRef(0);

  function productOf(card: SavedProductCard) {
    return card.productId ? catalogProducts.find((p) => p.id === card.productId) : undefined;
  }

  // "Vaskemaskin #2 (×2)" — the same naming the customer's pickup checklists use.
  function cardName(cardId: number): string {
    const card = cards.find((c) => c.cardId === cardId);
    const product = card ? productOf(card) : undefined;
    if (!card || !product) return String(cardId);
    const base = getCalculatorProductName({ product, itemName: card.modelNumber, label: productLabel(cardLocale, product) });
    const siblings = cards.filter((c) => c.productId === card.productId);
    const name = siblings.length > 1 ? `${base} #${siblings.indexOf(card) + 1}` : base;
    return card.amount > 1 ? `${name} (×${card.amount})` : name;
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}/website-items`, { credentials: "include", cache: "no-store" });
        const json = await res.json();
        if (cancelled) return;
        if (!json?.ok || !json.details) throw new Error(json?.reason ?? "load failed");
        const loadedCards: SavedProductCard[] = json.productCards;
        const products: CatalogProduct[] = json.catalogProducts;
        const loaded: AdminOrderDetails = json.details;
        const nameOf = (cardId: number) => {
          const card = loadedCards.find((c) => c.cardId === cardId);
          const product = card?.productId ? products.find((p) => p.id === card.productId) : undefined;
          return card && product
            ? getCalculatorProductName({ product, itemName: card.modelNumber, label: productLabel("no", product) })
            : "";
        };
        const loadedStops = stopsFromDetails(loaded.pickups, loadedCards, nameOf);
        const rest: Details = {
          customer: loaded.customer,
          delivery: loaded.delivery,
          preferredDate: loaded.preferredDate,
          timeWindow: loaded.timeWindow,
        };
        setCatalogProducts(products);
        setCategories(json.categories ?? []);
        setCards(loadedCards);
        setCollapsedCardIds(new Set(loadedCards.map((card) => card.cardId)));
        setStops(loadedStops);
        setDetails(rest);
        const storedTime = parseTimeWindowValue(rest.timeWindow);
        setCustomTime(storedTime.selectedTimeWindow === "custom" ? { from: storedTime.customTimeFrom, to: storedTime.customTimeTo } : null);
        setInitialKey(JSON.stringify({ cards: loadedCards, stops: loadedStops, details: rest }));
        const handling = json.handling ?? {};
        setAdjustments({
          rabatt: handling.rabatt ?? "",
          leggTil: handling.leggTil ?? "",
          subcontractorMinus: handling.subcontractorMinus ?? "",
          subcontractorPlus: handling.subcontractorPlus ?? "",
        });
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const currentKey = details ? JSON.stringify({ cards, stops, details }) : null;
  const dirty = (!!initialKey && currentKey !== initialKey) || !!pricingDraft || useNewPrices;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const payload = useMemo(() => {
    if (!details) return null;
    const saveDetails: AdminOrderDetails = { ...details, pickups: stopsForSave(stops, cardName), drivingDistanceOverride: null };
    return {
      productCards: cards,
      details: saveDetails,
      // The calculator's own choices ride along, so they're priced and saved with the edits.
      ...calculatorDraftBody(pricingDraft),
      // Today's catalog prices only when the admin chose "Use new price";
      // otherwise the order keeps the prices it was saved with.
      ...(useNewPrices ? { useCurrentPrices: true } : {}),
    };
    // cardName reads cards/catalogProducts, both already dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, stops, details, catalogProducts, pricingDraft, useNewPrices]);

  const blockers: EditorBlocker[] = details
    ? [
        ...editorBlockers(cards, stops, catalogProducts),
        ...(customTime && !isTimeWindowComplete(details.timeWindow) ? (["TIME_WINDOW_INCOMPLETE"] as const) : []),
      ]
    : [];
  // A stored window that's neither a preset nor a from-to range (older free text).
  const storedWindow = parseTimeWindowValue(details?.timeWindow);
  const legacyTimeWindow =
    !customTime && storedWindow.selectedTimeWindow && storedWindow.selectedTimeWindow !== "custom" && !PRESET_TIME_WINDOWS.includes(storedWindow.selectedTimeWindow as PresetTimeWindow)
      ? storedWindow.selectedTimeWindow
      : null;

  function setCustomTimeRange(range: { from: string; to: string }) {
    setCustomTime(range);
    const timeWindow = buildTimeWindowValue({ selectedTimeWindow: "custom", customTimeFrom: range.from, customTimeTo: range.to });
    setDetails((current) => (current ? { ...current, timeWindow } : current));
  }

  const reasonText: Record<string, string> = {
    PRODUCT_WITHOUT_PICKUP: t("Every product needs a pickup address.", "Hvert produkt må ha en henteadresse."),
    TIME_WINDOW_INCOMPLETE: t("Choose a start and end time, with the end after the start.", "Velg start- og sluttid, der slutten er etter starten."),
    SIZE_BRACKETS_REQUIRED: t("Choose the size and weight of every item.", "Velg størrelse og vekt for alle varer."),
    ITEM_NAME_REQUIRED: t(
      "Say what each item is, and which company made it if the manufacturer is \"other\".",
      "Skriv hva hver vare er, og hvilket firma den er fra hvis produsenten er «annen».",
    ),
    INSTALL_OPTION_REQUIRED: t("Installation only needs an installation chosen.", "Kun montering krever at en montering er valgt."),
    UNKNOWN_PRODUCT: t("One of the products isn't sold on the website.", "En av varene selges ikke på nettsiden."),
    NOT_EDITABLE_STATUS: t("This order is closed and can't be changed.", "Denne bestillingen er avsluttet og kan ikke endres."),
    INVALID_DETAILS: t("Check the name, phone and email.", "Sjekk navn, telefon og e-post."),
    FORBIDDEN: t("Only admins can change website orders.", "Kun administratorer kan endre nettsidebestillinger."),
    PRICES_OUTDATED: t(
      "This order was saved with older prices, so this change can't be priced as it is.",
      "Denne bestillingen ble lagret med eldre priser, så endringen kan ikke prises slik den er.",
    ),
  };
  // The pickup blocker names the products, so the admin knows which ones to tick.
  const blockerText = (blocker: EditorBlocker) => {
    if (blocker === "PICKUP_WITHOUT_PRODUCT") {
      const numbers = stopsWithoutProducts(stops).map((i) => i + 1).join(", ");
      return t(`Choose the products collected at pickup ${numbers}, or remove it.`, `Velg produktene som hentes på henting ${numbers}, eller fjern den.`);
    }
    if (blocker !== "PRODUCT_WITHOUT_PICKUP") return reasonText[blocker];
    const names = findCardsWithoutPickup(stops, cards).map(cardName).join(", ");
    return t(`Needs a pickup address: ${names}.`, `Mangler henteadresse: ${names}.`);
  };
  // The server's dry run reports the same rules — don't repeat a blocker already listed.
  const showError = !!error && !blockers.some((blocker) => reasonText[blocker] === error);

  async function send(dryRun: boolean) {
    const res = await fetch(`/api/orders/${orderId}/website-items`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ ...payload, dryRun, ...(dryRun ? {} : { skipCustomerEmail }) }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok && !!json?.ok, json };
  }

  // Every change priced on the server (debounced) — the same pricing the save uses.
  const payloadKey = payload ? JSON.stringify(payload) : "";
  useEffect(() => {
    if (!payloadKey) return;
    const seq = ++previewSeq.current;
    const timer = setTimeout(async () => {
      setPreviewing(true);
      try {
        const { ok, json } = await send(true);
        if (seq !== previewSeq.current) return;
        setPreview(ok ? { comparison: json.comparison, calculator: json.calculator } : null);
        if (ok) setFirstCalculator((current) => current ?? json.calculator);
        setError(ok ? "" : (json?.reason && reasonText[json.reason]) || t("Couldn't price the order.", "Kunne ikke prise bestillingen."));
        setPricesOutdated(!ok && json?.reason === "PRICES_OUTDATED");
      } catch {
        if (seq === previewSeq.current) setPreview(null);
      } finally {
        if (seq === previewSeq.current) setPreviewing(false);
      }
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payloadKey]);

  async function handleSave() {
    if (blockers.length > 0 || saving || (pricesOutdated && !useNewPrices)) return;
    setError("");
    setSaving(true);
    try {
      const { ok, json } = await send(false);
      if (!ok) {
        setError((json?.reason && reasonText[json.reason]) || t("Couldn't save the order.", "Kunne ikke lagre bestillingen."));
        return;
      }
      onSaved(t("Order saved.", "Bestillingen er lagret.") + customerEmailNote(json.customerEmail, locale));
    } catch {
      setError(t("Couldn't save the order.", "Kunne ikke lagre bestillingen."));
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return <p className="py-6 text-sm text-red-600">{t("Couldn't load the order.", "Kunne ikke laste bestillingen.")}</p>;
  }
  if (!details) {
    return <p className="py-6 text-sm text-black/50">{t("Loading order…", "Laster bestilling…")}</p>;
  }

  const fieldClass = "customInput w-full";
  const labelClass = "mb-1 block text-xs font-medium text-textColorThird";
  const sectionClass = "customContainer flex flex-col gap-4";
  const updateDetails = (patch: Partial<Details>) => setDetails((current) => (current ? { ...current, ...patch } : current));
  const updateStop = (index: number, patch: Partial<EditorStop>) =>
    setStops((current) => current.map((stop, i) => (i === index ? { ...stop, ...patch } : stop)));
  const productCards = cards.filter((card) => !!productOf(card));
  const sizePricedOnOrder = new Set(productCards.filter((card) => isSizePricedProduct(productOf(card)!)).map((c) => c.productId));
  const isSplit = stops.length > 1;

  function addProduct(productId: string) {
    if (!productId) return;
    const next = addProductToOrder(cards, stops, productId);
    setCards(next.cards);
    setStops(next.stops);
  }

  function removeCard(cardId: number) {
    // A card added later may reuse this id — it should open expanded.
    setCollapsedCardIds((current) => {
      const next = new Set(current);
      next.delete(cardId);
      return next;
    });
    const next = removeCardFromOrder(cards, stops, cardId);
    setCards(next.cards);
    setStops(next.stops);
  }

  function updateCard(next: SavedProductCard) {
    setCards((current) => current.map((card) => (card.cardId === next.cardId ? next : card)));
  }


  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        {/* Products — the website's cards, so the rules match the customer's */}
        <section className={sectionClass}>
          <h3 className="text-lg font-semibold text-logoblue">{t("Products", "Produkter")}</h3>

          {productCards.length === 0 && <p className="text-sm text-black/50">{t("No products.", "Ingen produkter.")}</p>}
          {productCards.map((card) => {
            const product = productOf(card)!;
            const sizePriced = isSizePricedProduct(product);
            const siblings = productCards.filter((c) => c.productId === card.productId);
            return (
              <WhiteGoodsProductCard
                key={card.cardId}
                locale={cardLocale}
                customerType={details.customer.customerType ?? "private"}
                product={product}
                value={card}
                deliveryPreview={previewCardDeliveryOptions(cards, catalogProducts, card.cardId)}
                onChange={updateCard}
                onRemove={() => removeCard(card.cardId)}
                defaultOpen={!collapsedCardIds.has(card.cardId)}
                // Paler than the customer's flow, so the admin editor reads calmer.
                tone="light"
                variantNumber={siblings.length > 1 ? siblings.indexOf(card) + 1 : undefined}
                // Last section of the card: a size-priced item's name / size /
                // weight (one card per item, so no quantity), else the quantity.
                belowOptions={
                  sizePriced
                    ? (nextStep) => (
                        <SizeBracketPicker
                          embedded
                          firstStep={nextStep}
                          locale={cardLocale}
                          customerType={details.customer.customerType ?? "private"}
                          product={product}
                          selectedIds={getSelectedSizeOptionIds(cards, product)}
                          dimensions={getSizeDimensions(cards, product)}
                          itemName={card.modelNumber}
                          onSelect={(p, optionId) => setCards((current) => applySizeBracketSelection(current, p, optionId))}
                          onSelectDimension={(p, axis, valueCm) => setCards((current) => applySizeDimension(current, p, axis, valueCm))}
                          onChangeItemName={(p, name) => setCards((current) => applyItemName(current, p, name))}
                        />
                      )
                    : (nextStep) => (
                        // Numbered like the card's own sections; the field itself is
                        // the booking app's (ProductCardNew), full width.
                        <div>
                          <SectionHeader
                            step={nextStep}
                            title={bookingText(locale, "Product amount")}
                            subtitle={t("How many of this product, with these choices?", "Hvor mange av dette produktet, med disse valgene?")}
                          />
                          <input
                            type="number"
                            min={1}
                            className="customInput w-full"
                            value={card.amount}
                            onChange={(e) => updateCard({ ...card, amount: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                          />
                        </div>
                      )
                }
              />
            );
          })}

          {/* Last, like the booking app's "Add extra products": opens the product list. */}
          {addingProduct ? (
            <select
              autoFocus
              className="customInput h-12 w-full"
              value=""
              onChange={(e) => {
                addProduct(e.target.value);
                setAddingProduct(false);
              }}
              onBlur={() => setAddingProduct(false)}
            >
              <option value="">{t("Choose a product…", "Velg et produkt…")}</option>
              {categories.map((category) => (
                <optgroup key={category.code} label={t(category.labelEn, category.labelNo)}>
                  {category.productIds
                    .map((id) => catalogProducts.find((p) => p.id === id))
                    .filter((p): p is CatalogProduct => !!p && p.active && !sizePricedOnOrder.has(p.id))
                    .map((product) => (
                      <option key={product.id} value={product.id}>
                        {productLabel(cardLocale, product)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          ) : (
            <button
              type="button"
              className="h-12 w-full rounded-full bg-logoblue/10 text-base font-semibold text-logoblue transition hover:bg-logoblue/15"
              onClick={() => setAddingProduct(true)}
            >
              {t("Add extra products", "Legg til flere produkter")}
            </button>
          )}
        </section>

        {/* Pickup addresses, each with the products collected there — styled
            like the booking app's PickupLocations (bordered stops, dashed add). */}
        <section className={sectionClass}>
          <div>
            <h3 className="text-lg font-semibold text-logoblue">{t("Pickup addresses", "Henteadresser")}</h3>
            {isSplit && (
              <p className="text-sm text-black/50">
                {t("Choose which products are collected at each address.", "Velg hvilke produkter som hentes på hver adresse.")}
              </p>
            )}
          </div>
          {stops.map((stop, index) => (
            <div key={index} className="rounded-xl border border-neutral-200 p-4">
              <CardHeading
                icon={index + 1}
                title={`${t("Pickup", "Henting")} ${index + 1}`}
                summary={[stop.placeName, stop.address].filter(Boolean).join(" · ")}
                action={
                  isSplit && (
                    <button
                      type="button"
                      onClick={() => setStops((current) => removeStop(current, cards, index))}
                      className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border hover:bg-red-700 hover:text-white"
                      aria-label={`${t("Remove pickup", "Fjern henting")} ${index + 1}`}
                    >
                      -
                    </button>
                  )
                }
              />

              <div className="mb-3">
                <span className={labelClass}>{t("Type", "Type")}</span>
                <div className="grid grid-cols-3 gap-2">
                  {SOURCES.map((source) => (
                    <ChoiceButton
                      key={source}
                      wide
                      selected={stop.source === source}
                      onClick={() => updateStop(index, source === "store" ? { source, floor: null, liftAvailable: false } : { source })}
                    >
                      {SOURCE_ICONS[source]}
                      {source === "store" ? t("Store", "Butikk") : source === "private" ? t("Private", "Privat") : t("Business", "Bedrift")}
                    </ChoiceButton>
                  ))}
                </div>
              </div>

              <div className="mb-3">
                <span className={labelClass}>{t("Address", "Adresse")}</span>
                <AddressAutocompleteInput
                  value={stop.address}
                  onChange={(address) => updateStop(index, { address })}
                  placeholder={t("Enter a location", "Skriv inn et sted")}
                  locale={locale}
                  icon={<SearchIcon />}
                />
                {isSplit && stop.cardIds.length > 0 && !stop.address.trim() && (
                  <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {t("Add an address — the products here have no pickup yet.", "Legg til en adresse — produktene her har ingen henting ennå.")}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {pickupFieldsFor(stop.source).placeName && (
                  <label className="sm:col-span-2">
                    <span className={labelClass}>{t("Place name", "Stedsnavn")}</span>
                    <input className={fieldClass} value={stop.placeName} onChange={(e) => updateStop(index, { placeName: e.target.value })} />
                  </label>
                )}
                {pickupFieldsFor(stop.source).floor && (
                  <>
                    <label>
                      <span className={labelClass}>{t("Floor", "Etasje")}</span>
                      <input
                        type="number"
                        className={fieldClass}
                        value={stop.floor ?? ""}
                        onChange={(e) => updateStop(index, { floor: e.target.value === "" || e.target.value === "0" ? null : Number(e.target.value) })}
                      />
                    </label>
                    <label className="flex items-end gap-2 pb-2 text-sm">
                      <input type="checkbox" checked={stop.liftAvailable} onChange={(e) => updateStop(index, { liftAvailable: e.target.checked })} />
                      {t("Lift available", "Heis tilgjengelig")}
                    </label>
                  </>
                )}
                {pickupFieldsFor(stop.source).contactPerson && (
                  <>
                    <label>
                      <span className={labelClass}>{t("Contact name", "Kontaktperson")}</span>
                      <input className={fieldClass} value={stop.contactName} onChange={(e) => updateStop(index, { contactName: e.target.value })} />
                    </label>
                    <label>
                      <span className={labelClass}>{t("Contact phone", "Kontakttelefon")}</span>
                      <input
                        type="tel"
                        inputMode="tel"
                        className={fieldClass}
                        value={stop.contactPhone}
                        onChange={(e) => updateStop(index, { contactPhone: e.target.value })}
                      />
                    </label>
                  </>
                )}
              </div>

              <label className="mt-3 block">
                <span className={labelClass}>{t("Comment for this pickup", "Kommentar til hentestedet")}</span>
                <textarea
                  rows={2}
                  className={`${fieldClass} resize-none`}
                  value={stop.comment ?? ""}
                  placeholder={t("e.g. gate code, use the loading dock", "f.eks. portkode, bruk varemottaket")}
                  onChange={(e) => updateStop(index, { comment: e.target.value })}
                />
              </label>

              <div className="mt-4 border-t border-neutral-200 pt-4">
                <p className={labelClass}>{t("Products picked up here", "Produkter som hentes her")}</p>
                {!isSplit ? (
                  <p className="text-sm text-black/60">{t("All products are picked up here.", "Alle produkter hentes her.")}</p>
                ) : productCards.length === 0 ? (
                  <p className="text-sm text-black/50">{t("No products yet.", "Ingen produkter ennå.")}</p>
                ) : (
                  // Chips: filled = here, red = on no pickup yet, grey = at another pickup.
                  <div className="flex flex-wrap gap-2">
                    {productCards.map((card) => {
                      const here = stop.cardIds.includes(card.cardId);
                      const elsewhere = stops.findIndex((s, i) => i !== index && s.cardIds.includes(card.cardId));
                      const unassigned = !here && elsewhere === -1;
                      return (
                        <button
                          key={card.cardId}
                          type="button"
                          aria-pressed={here}
                          onClick={() => setStops((current) => toggleCardOnStop(current, index, card.cardId, !here))}
                          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                            here
                              ? "border-logoblue bg-logoblue text-white"
                              : unassigned
                                ? "border-red-300 bg-red-50 text-red-700 hover:border-red-500"
                                : "border-neutral-200 text-black/50 hover:border-logoblue/50"
                          }`}
                        >
                          <span aria-hidden="true">{here ? "✓" : "+"}</span>
                          <span>{cardName(card.cardId)}</span>
                          {elsewhere !== -1 && !here && (
                            <span className="text-xs opacity-70">
                              ({t("pickup", "henting")} {elsewhere + 1})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
                {isSplit && stop.cardIds.length === 0 && (
                  <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {t("Choose the products collected here, or remove this pickup.", "Velg produktene som hentes her, eller fjern denne hentingen.")}
                  </div>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setStops((current) => addStop(current))}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-lineSecondary bg-logoblue/5 p-4 font-medium text-logoblue hover:border-logoblue/50"
          >
            <PlusIcon />
            {t("Add pickup address", "Legg til henteadresse")}
          </button>
        </section>

        {/* Delivery — same card style as the pickup stops */}
        <section className={sectionClass}>
          <h3 className="text-lg font-semibold text-logoblue">{t("Delivery", "Levering")}</h3>
          <div className="rounded-xl border border-neutral-200 p-4">
            <CardHeading
              icon={<TruckIcon />}
              title={t("Delivery address", "Leveringsadresse")}
              summary={[details.delivery.address, details.preferredDate, details.timeWindow].filter(Boolean).join(" · ")}
            />

            <div className="mb-3">
              <span className={labelClass}>{t("Address", "Adresse")}</span>
              <AddressAutocompleteInput
                value={details.delivery.address}
                onChange={(address) => updateDetails({ delivery: { ...details.delivery, address } })}
                placeholder={t("Enter a location", "Skriv inn et sted")}
                locale={locale}
                icon={<SearchIcon />}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label>
                <span className={labelClass}>{t("Floor", "Etasje")}</span>
                <input
                  type="number"
                  className={fieldClass}
                  value={details.delivery.floor ?? ""}
                  onChange={(e) =>
                    updateDetails({
                      delivery: { ...details.delivery, floor: e.target.value === "" || e.target.value === "0" ? null : Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input
                  type="checkbox"
                  checked={details.delivery.liftAvailable}
                  onChange={(e) => updateDetails({ delivery: { ...details.delivery, liftAvailable: e.target.checked } })}
                />
                {t("Lift available", "Heis tilgjengelig")}
              </label>
            </div>

            <label className="mt-3 block">
              <span className={labelClass}>{t("Comment for the delivery", "Kommentar til leveringen")}</span>
              <textarea
                rows={2}
                className={`${fieldClass} resize-none`}
                value={details.delivery.comment ?? ""}
                placeholder={t("e.g. gate code, which entrance", "f.eks. portkode, hvilken inngang")}
                onChange={(e) => updateDetails({ delivery: { ...details.delivery, comment: e.target.value } })}
              />
            </label>

            <div className="mt-4 flex flex-col gap-3 border-t border-neutral-200 pt-4">
              <label>
                <span className={labelClass}>{t("Date", "Dato")}</span>
                <DatePicker wide clearable locale={locale} fieldClassName={fieldClass} value={details.preferredDate} onChange={(value) => updateDetails({ preferredDate: value })} />
              </label>
              <div>
                <span className={labelClass}>{t("Time window", "Tidsvindu")}</span>
                {/* The presets, a specific time (any from/to — admins aren't limited like
                    customers), and an older free-text window kept as its own option.
                    Equal-width buttons across the card. */}
                <div className="grid grid-cols-1 gap-2 sm:auto-cols-fr sm:grid-flow-col">
                  {[...(legacyTimeWindow ? [legacyTimeWindow] : []), ...PRESET_TIME_WINDOWS].map((window) => (
                    <ChoiceButton
                      key={window}
                      wide
                      selected={!customTime && details.timeWindow === window}
                      onClick={() => {
                        setCustomTime(null);
                        updateDetails({ timeWindow: window });
                      }}
                    >
                      {window}
                    </ChoiceButton>
                  ))}
                  <ChoiceButton wide selected={!!customTime} onClick={() => setCustomTimeRange(customTime ?? { from: "", to: "" })}>
                    {t("Custom time", "Eget tidspunkt")}
                  </ChoiceButton>
                </div>
                {customTime && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <label>
                      <span className={labelClass}>{t("From", "Fra")}</span>
                      <input
                        type="time"
                        className={fieldClass}
                        value={customTime.from}
                        onChange={(e) => setCustomTimeRange({ ...customTime, from: e.target.value })}
                      />
                    </label>
                    <label>
                      <span className={labelClass}>{t("To", "Til")}</span>
                      <input
                        type="time"
                        className={fieldClass}
                        value={customTime.to}
                        onChange={(e) => setCustomTimeRange({ ...customTime, to: e.target.value })}
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Customer */}
        <section className={sectionClass}>
          <h3 className="text-lg font-semibold text-logoblue">{t("Customer", "Kunde")}</h3>
          <div className="rounded-xl border border-neutral-200 p-4">
            <CardHeading
              icon={details.customer.customerType === "business" ? <BuildingIcon /> : <HomeIcon />}
              title={details.customer.name || t("Customer", "Kunde")}
              summary={[details.customer.phone, details.customer.email].filter(Boolean).join(" · ")}
            />

            <div className="mb-3">
              <span className={labelClass}>{t("Customer type", "Kundetype")}</span>
              <div className="grid grid-cols-2 gap-2">
                {(["private", "business"] as const).map((type) => (
                  <ChoiceButton
                    key={type}
                    wide
                    selected={details.customer.customerType === type}
                    onClick={() => updateDetails({ customer: { ...details.customer, customerType: type } })}
                  >
                    {type === "private" ? <HomeIcon /> : <BuildingIcon />}
                    {type === "private" ? t("Private", "Privat") : t("Business", "Bedrift")}
                  </ChoiceButton>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className={labelClass}>{t("Name", "Navn")}</span>
                <input
                  autoComplete="off"
                  className={fieldClass}
                  value={details.customer.name}
                  onChange={(e) => updateDetails({ customer: { ...details.customer, name: e.target.value } })}
                />
              </label>
              <label>
                <span className={labelClass}>{t("Phone", "Telefon")}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  className={fieldClass}
                  value={details.customer.phone}
                  onChange={(e) => updateDetails({ customer: { ...details.customer, phone: e.target.value } })}
                />
              </label>
              <label>
                <span className={labelClass}>{t("Email", "E-post")}</span>
                <input
                  type="email"
                  autoComplete="off"
                  className={fieldClass}
                  value={details.customer.email}
                  onChange={(e) => updateDetails({ customer: { ...details.customer, email: e.target.value } })}
                />
              </label>
            </div>

            <label className="mt-4 block border-t border-neutral-200 pt-4">
              <span className={labelClass}>{t("Customer comments", "Kundens kommentar")}</span>
              <textarea
                rows={3}
                className={`${fieldClass} resize-none`}
                value={details.customer.comments}
                placeholder={t("No comments from the customer.", "Ingen kommentar fra kunden.")}
                onChange={(e) => updateDetails({ customer: { ...details.customer, comments: e.target.value } })}
              />
            </label>
          </div>
        </section>

        {/* Last in the left column, like the Overview: what blocks saving, then
            [Delete order] [Cancel] [Save changes] in one row. */}
        <div className="flex flex-col gap-2">
          {blockers.length > 0 && (
            <ul className="list-disc pl-5 text-sm font-medium text-red-600">
              {blockers.map((blocker) => (
                <li key={blocker}>{blockerText(blocker)}</li>
              ))}
            </ul>
          )}
          {showError && <p className="text-sm font-medium text-red-600">{error}</p>}
          {/* Prices never move by themselves: an older order whose saved prices
              today's catalog no longer gives can only be re-priced on purpose. */}
          {pricesOutdated && !useNewPrices && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
              <p>
                {t(
                  "Use today's prices for this order? Its total changes when you press Save, not before.",
                  "Bruke dagens priser for denne bestillingen? Totalen endres når du trykker Lagre, ikke før.",
                )}
              </p>
              <button
                type="button"
                onClick={() => setUseNewPrices(true)}
                className="mt-2 rounded-md bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800"
              >
                {t("Use new price", "Bruk ny pris")}
              </button>
            </div>
          )}
          {useNewPrices && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-logoblue/20 bg-logoblue/5 px-3 py-2 text-sm text-logoblue">
              <span>{t("This save uses today's prices.", "Denne lagringen bruker dagens priser.")}</span>
              <button type="button" onClick={() => setUseNewPrices(false)} className="font-semibold underline">
                {t("Keep the saved prices", "Behold de lagrede prisene")}
              </button>
            </div>
          )}
          <SkipCustomerEmailCheckbox checked={skipCustomerEmail} onChange={setSkipCustomerEmail} locale={locale} />
          <div className="flex flex-wrap items-center gap-3">
            {besideSave}
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="inline-flex h-12 shrink-0 items-center justify-center rounded-full border border-black/15 px-5 text-base font-semibold text-black/70 hover:bg-black/5 disabled:opacity-50"
            >
              {t("Cancel", "Avbryt")}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!dirty || saving || blockers.length > 0 || (pricesOutdated && !useNewPrices)}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-logoblue px-5 text-base font-semibold text-white disabled:opacity-50"
            >
              {saving ? t("Saving…", "Lagrer…") : t("Save changes", "Lagre endringer")}
            </button>
          </div>
        </div>
      </div>

      {/* The price against what was paid, then the Overview's calculator (set to 0, discount, extra, partner minus/plus),
          priced together with the edits above and saved with them. */}
      <div className="flex flex-col gap-4 lg:self-start">
        {preview && (
          <section className={sectionClass}>
            <h3 className="text-lg font-semibold text-logoblue">{t("Payment", "Betaling")}</h3>
            <WebsiteOrderPaymentSummary
              comparison={preview.comparison}
              locale={locale}
              totalLabel={t("New total (incl. VAT)", "Ny total (inkl. MVA)")}
            />
          </section>
        )}
        {firstCalculator ? (
          <WebsiteOrderCalculator
            orderId={orderId}
            calculator={firstCalculator}
            adjustments={adjustments}
            adjustmentLines={adjustmentLines}
            missingFromLines={0}
            storedTotal={storedTotal}
            currentPricesTotal={currentPricesTotal}
            priceChanges={priceChanges}
            savedPricesIncomplete={savedPricesIncomplete}
            locale={locale}
            onDraftChange={setPricingDraft}
            externalPricing={{
              view: preview?.calculator ?? null,
              previewing,
              useNewPrice: useNewPrices,
              onUseNewPrice: () => setUseNewPrices(true),
            }}
          />
        ) : (
          <section className={sectionClass}>
            <p className="text-sm text-black/50">
              {previewing ? t("Calculating…", "Beregner…") : t("No price yet.", "Ingen pris ennå.")}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
