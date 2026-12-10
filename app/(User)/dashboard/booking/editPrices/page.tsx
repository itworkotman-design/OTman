"use client";

import { useEffect, useMemo, useState } from "react";
import { DatePicker } from "@otman/ui";
import { DELIVERY_TYPES, OPTION_CATEGORIES, OPTION_CODES } from "@/lib/booking/constants";
import {
  normalizeProductCustomSections,
  type ProductCustomSection,
} from "@/lib/products/customSections";
import {
  createDefaultProductAutoDeliveryPrice,
  normalizeProductAutoDeliveryPrice,
  type ProductAutoDeliveryPrice,
} from "@/lib/products/autoDeliveryPrice";
import {
  createDefaultProductDeliveryTypes,
  normalizeProductDeliveryTypes,
  type DeliveryTypeKey,
  type ProductDeliveryType,
} from "@/lib/products/deliveryTypes";
import {
  createDefaultPriceListSettings,
  normalizePriceListSettings,
  type PriceListSettings,
} from "@/lib/products/priceListSettings";
import { DEVIATION_FEE_OPTIONS } from "@/lib/booking/pricing/deviationFees";
import { normalizeIncludedKm } from "@/lib/booking/pricing/distanceCharges";
import { hasEnglishDescriptionColumn } from "@/lib/products/englishDescription";
import WebsitePriceListMenu from "@/app/_components/Dahsboard/booking/WebsitePriceListMenu";
import WeightClassPricingSettings from "@/app/_components/Dahsboard/booking/WeightClassPricingSettings";
import {
  normalizeWeightClass,
  WEIGHT_CLASSES,
  WEIGHT_CLASS_LABELS,
  type WeightClass,
} from "@/lib/products/weightClass";
import type { DeliveryOnlyProduct } from "@/lib/products/deliveryOnlyProducts";
import {
  isWebsitePriceList,
  splitWebsitePriceLists,
} from "@/lib/products/websitePriceLists";

type PriceListSummary = {
  id: string;
  name: string;
  code: string;
};

type PriceListItem = {
  id: string;
  productId?: string;
  productOptionId?: string;
  productName?: string;
  productCode?: string;
  productType?: "PHYSICAL" | "PALLET" | "LABOR";
  allowDeliveryTypes?: boolean;
  allowQuantity?: boolean;
  allowInstallOptions?: boolean;
  allowReturnOptions?: boolean;
  allowExtraServices?: boolean;
  allowPeopleCount?: boolean;
  allowHoursInput?: boolean;
  allowModelNumber?: boolean;
  autoXtraPerPallet?: boolean;
  autoDeliveryPrice?: ProductAutoDeliveryPrice;
  deliveryTypes?: ProductDeliveryType[];
  customSections?: ProductCustomSection[];
  weightClass?: WeightClass | null;
  optionCode: string;
  optionLabel?: string | null;
  description: string | null;
  descriptionEn?: string | null;
  category?: string | null;
  sortOrder: number;
  customerPrice: string;
  subcontractorPrice: string;
  discountAmount: string;
  discountEndsAt: string | null;
  effectiveCustomerPrice: string;
  isActive: boolean;
  type?: string;
};

type EditableRow = PriceListItem & {
  productType?: "PHYSICAL" | "PALLET" | "LABOR";
  allowDeliveryTypes?: boolean;
  allowQuantity?: boolean;
  allowInstallOptions?: boolean;
  allowReturnOptions?: boolean;
  allowExtraServices?: boolean;
  allowPeopleCount?: boolean;
  allowHoursInput?: boolean;
  allowModelNumber?: boolean;
  autoXtraPerPallet?: boolean;
  autoDeliveryPrice?: ProductAutoDeliveryPrice;
  deliveryTypes?: ProductDeliveryType[];
  customSections?: ProductCustomSection[];

  saving?: boolean;
  saved?: boolean;
  error?: string | null;
};

type PriceListData = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  settings: PriceListSettings;
  isActive: boolean;
  items: PriceListItem[];
  specialOptions: PriceListItem[];
  deliveryOnlyProducts?: DeliveryOnlyProduct[];
};

type ProductSettingsDraft = {
  productType: "PHYSICAL" | "PALLET" | "LABOR";
  allowDeliveryTypes: boolean;
  allowQuantity: boolean;
  allowInstallOptions: boolean;
  allowReturnOptions: boolean;
  allowExtraServices: boolean;
  allowPeopleCount: boolean;
  allowHoursInput: boolean;
  allowModelNumber: boolean;
  autoXtraPerPallet: boolean;
  autoDeliveryPrice: ProductAutoDeliveryPrice;
  deliveryTypes: ProductDeliveryType[];
  customSections: ProductCustomSection[];
  // Website weight class (return + no-lift floor price); null = unset (light).
  weightClass: WeightClass | null;
};

function createDraftId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildProductSettingsDefaults(
  productType: ProductSettingsDraft["productType"],
): ProductSettingsDraft {
  switch (productType) {
    case "PALLET":
      return {
        productType: "PALLET",
        allowDeliveryTypes: true,
        allowQuantity: true,
        allowInstallOptions: false,
        allowReturnOptions: false,
        allowExtraServices: false,
        allowPeopleCount: false,
        allowHoursInput: false,
        allowModelNumber: true,
        autoXtraPerPallet: true,
        autoDeliveryPrice: createDefaultProductAutoDeliveryPrice(),
        deliveryTypes: createDefaultProductDeliveryTypes(),
        customSections: [],
        weightClass: null,
      };
    case "LABOR":
      return {
        productType: "LABOR",
        allowDeliveryTypes: false,
        allowQuantity: false,
        allowInstallOptions: true,
        allowReturnOptions: false,
        allowExtraServices: false,
        allowPeopleCount: false,
        allowHoursInput: true,
        allowModelNumber: true,
        autoXtraPerPallet: false,
        autoDeliveryPrice: createDefaultProductAutoDeliveryPrice(),
        deliveryTypes: createDefaultProductDeliveryTypes(),
        customSections: [],
        weightClass: null,
      };
    case "PHYSICAL":
    default:
      return {
        productType: "PHYSICAL",
        allowDeliveryTypes: true,
        allowQuantity: true,
        allowInstallOptions: true,
        allowReturnOptions: true,
        allowExtraServices: true,
        allowPeopleCount: false,
        allowHoursInput: false,
        allowModelNumber: true,
        autoXtraPerPallet: false,
        autoDeliveryPrice: createDefaultProductAutoDeliveryPrice(),
        deliveryTypes: createDefaultProductDeliveryTypes(),
        customSections: [],
        weightClass: null,
      };
  }
}

function getDeliveryTypeEditorTitle(key: ProductDeliveryType["key"]) {
  switch (key) {
    case "FIRST_STEP":
      return "Delivery";
    case "INDOOR":
      return "Innbæring";
    case "INSTALL_ONLY":
      return "Install only";
    case "RETURN_ONLY":
      return "Return only";
    default:
      return key;
  }
}

function supportsXtraPrice(key: ProductDeliveryType["key"]) {
  return false;
}

function getDeliveryTypePricePlaceholder(key: ProductDeliveryType["key"]) {
  switch (key) {
    case "FIRST_STEP":
      return "Delivery price";
    case "INDOOR":
      return "Innbæring price";
    case "INSTALL_ONLY":
      return "Install only price";
    case "RETURN_ONLY":
      return "Return only price";
    default:
      return "Price";
  }
}

function getDeliveryTypeXtraPlaceholder(key: ProductDeliveryType["key"]) {
  switch (key) {
    case "FIRST_STEP":
      return "Extra levering price";
    case "INDOOR":
      return "Extra innbæring price";
    default:
      return "XTRA price";
  }
}

type ProductSettingFieldKey =
  | "allowDeliveryTypes"
  | "allowQuantity"
  | "allowHoursInput"
  | "autoXtraPerPallet";

const PRODUCT_SETTING_FIELDS: Array<{
  key: ProductSettingFieldKey;
  label: string;
}> = [
  { key: "allowDeliveryTypes", label: "Delivery type selection" },
  { key: "allowQuantity", label: "Quantity" },
  { key: "allowHoursInput", label: "Hours input" },
  { key: "autoXtraPerPallet", label: "Automatic pallet XTRA" },
];

// productType restricts which of these settings are relevant:
// PHYSICAL has neither hours (that's LABOR-only) nor pallet auto-xtra (that's PALLET-only);
// PALLET has no hours input; LABOR has no quantity or pallet auto-xtra.
const HIDDEN_PRODUCT_SETTING_FIELDS_BY_TYPE: Record<
  ProductSettingsDraft["productType"],
  ProductSettingFieldKey[]
> = {
  PHYSICAL: ["allowHoursInput", "autoXtraPerPallet"],
  PALLET: ["allowHoursInput"],
  LABOR: ["allowQuantity", "autoXtraPerPallet"],
};

function getVisibleProductSettingFields(
  productType: ProductSettingsDraft["productType"],
) {
  const hidden = HIDDEN_PRODUCT_SETTING_FIELDS_BY_TYPE[productType];
  return PRODUCT_SETTING_FIELDS.filter(({ key }) => !hidden.includes(key));
}

const GLOBAL_FEATURE_FIELDS: Array<{
  key: keyof Pick<
    ProductSettingsDraft,
    | "allowInstallOptions"
    | "allowReturnOptions"
    | "allowExtraServices"
    | "allowModelNumber"
  >;
  label: string;
}> = [
  { key: "allowInstallOptions", label: "Install options" },
  { key: "allowReturnOptions", label: "Return options" },
  { key: "allowExtraServices", label: "Utpakking / Demontering" },
  { key: "allowModelNumber", label: "Model number input" },
];

const DELIVERY_TYPE_FEATURE_FLAGS: Array<{
  key: keyof Pick<
    ProductDeliveryType,
    | "allowInstallOptions"
    | "allowExtraServices"
    | "allowReturnOptions"
    | "allowModelNumber"
  >;
  label: string;
}> = [
  { key: "allowInstallOptions", label: "Install options" },
  { key: "allowExtraServices", label: "Utpakking / Demontering" },
  { key: "allowReturnOptions", label: "Return options" },
  { key: "allowModelNumber", label: "Model number input" },
];

function isReturnRow(
  item: Pick<
    EditableRow,
    | "type"
    | "productId"
    | "category"
    | "optionCode"
    | "optionLabel"
    | "description"
  >,
) {
  return !item.productId && item.type === "return";
}

function isXtraRow(
  item: Pick<
    EditableRow,
    | "type"
    | "productId"
    | "category"
    | "optionCode"
    | "optionLabel"
    | "description"
  >,
) {
  return !item.productId && item.type === "xtra";
}

type AutomaticXtraKind = "INDOOR" | "FIRST_STEP";

function normalizeAutomaticXtraText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function inferAutomaticXtraKind(
  item: Pick<EditableRow, "optionCode" | "optionLabel" | "description">,
): AutomaticXtraKind {
  const signal = [
    normalizeAutomaticXtraText(item.optionCode),
    normalizeAutomaticXtraText(item.optionLabel),
    normalizeAutomaticXtraText(item.description),
  ].join(" ");

  if (
    signal.includes("first_step") ||
    signal.includes("first step") ||
    signal.includes("levering") ||
    signal.includes("delivery")
  ) {
    return "FIRST_STEP";
  }

  return "INDOOR";
}

function buildAutomaticXtraDraft(kind: AutomaticXtraKind) {
  if (kind === "FIRST_STEP") {
    return {
      code: "XTRAFIRST",
      label: "XTRA",
      description: "Ekstra levering",
    };
  }

  return {
    code: "XTRA",
    label: "XTRA",
    description: "Ekstra innbæring",
  };
}

function isExtraServiceRow(
  item: Pick<
    EditableRow,
    | "type"
    | "productId"
    | "category"
    | "optionCode"
    | "optionLabel"
    | "description"
  >,
) {
  return !item.productId && item.type === "extra_service";
}



export default function EditPricesPage() {
  const [selectedPriceListId, setSelectedPriceListId] = useState<string | null>(
    null,
  );
  const [priceLists, setPriceLists] = useState<PriceListSummary[]>([]);
  const [priceList, setPriceList] = useState<PriceListData | null>(null);
  const showEnglishDescription = hasEnglishDescriptionColumn(priceList?.name);
  const [creatingPriceList, setCreatingPriceList] = useState(false);
  const [editingPriceListName, setEditingPriceListName] = useState("");
  const [editingPriceListSettings, setEditingPriceListSettings] = useState(false);
  const [priceListSettingsDraft, setPriceListSettingsDraft] =
    useState<PriceListSettings>(createDefaultPriceListSettings());
  // Text of the "Included km" input, so it can be empty while typing; the
  // draft only takes a valid whole number (see normalizeIncludedKm).
  const [includedKmText, setIncludedKmText] = useState(
    String(createDefaultPriceListSettings().includedKm),
  );
  const [savingPriceListSettings, setSavingPriceListSettings] = useState(false);
  const [rows, setRows] = useState<EditableRow[]>([]);
  // Delivery-only products (no options, so no rows above) — see
  // lib/products/deliveryOnlyProducts.ts.
  const [deliveryOnlyProducts, setDeliveryOnlyProducts] = useState<
    DeliveryOnlyProduct[]
  >([]);
  const [deliveryOnlyNameDrafts, setDeliveryOnlyNameDrafts] = useState<
    Record<string, string>
  >({});
  const [deliveryOnlyStatus, setDeliveryOnlyStatus] = useState<
    Record<string, { saving?: boolean; saved?: boolean; error?: string | null }>
  >({});
  const [originalRows, setOriginalRows] = useState<
    Record<string, PriceListItem>
  >({});
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productSettingsDraft, setProductSettingsDraft] =
    useState<ProductSettingsDraft | null>(null);
  const [savingProductSettings, setSavingProductSettings] = useState(false);
  const [productSettingsError, setProductSettingsError] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activePriceListSummary = useMemo(() => {
    if (!priceLists.length) return null;

    if (selectedPriceListId) {
      const selected = priceLists.find(
        (item) => item.id === selectedPriceListId,
      );
      if (selected) return selected;
    }

    return priceLists[0] ?? null;
  }, [priceLists, selectedPriceListId]);

  const canEditActivePriceListName = !!activePriceListSummary;
  const canEditActivePriceListSettings = !!activePriceListSummary;

  useEffect(() => {
    async function loadPriceLists() {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch("/api/products/pricelists", {
          cache: "no-store",
        });

        const data = await res.json();

        if (!res.ok || !data.ok) {
          setError(data.reason ?? "Failed to load price lists");
          setPriceLists([]);
          return;
        }

        const nextPriceLists = data.priceLists ?? [];

        setPriceLists(nextPriceLists);

        setSelectedPriceListId((current) => {
          if (
            current &&
            nextPriceLists.some((item: PriceListSummary) => item.id === current)
          ) {
            return current;
          }

          return nextPriceLists[0]?.id ?? null;
        });
      } catch {
        setError("Something went wrong while loading price lists");
        setPriceLists([]);
      } finally {
        setLoading(false);
      }
    }

    loadPriceLists();
  }, []);

  useEffect(() => {
    async function loadActivePriceList() {
      if (!activePriceListSummary) {
        setPriceList(null);
        setPriceListSettingsDraft(createDefaultPriceListSettings());
        setRows([]);
        setDeliveryOnlyProducts([]);
        setOriginalRows({});
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const res = await fetch(
          `/api/products/pricelists/${activePriceListSummary.id}`,
          { cache: "no-store" },
        );

        const data = await res.json();

        if (!res.ok || !data.ok) {
          setError(data.reason ?? "Failed to load price list");
          setPriceList(null);
          setPriceListSettingsDraft(createDefaultPriceListSettings());
          setRows([]);
          setDeliveryOnlyProducts([]);
          setOriginalRows({});
          return;
        }

        setPriceList(data.priceList);
        setDeliveryOnlyProducts(data.priceList.deliveryOnlyProducts ?? []);
        setDeliveryOnlyNameDrafts({});
        setDeliveryOnlyStatus({});
        setPriceListSettingsDraft(
          normalizePriceListSettings(data.priceList.settings),
        );

        const combinedRows: EditableRow[] = [
          ...(data.priceList.items ?? []),
          ...(data.priceList.specialOptions ?? []),
        ];

        setRows(combinedRows);

        const originals = combinedRows.reduce(
          (acc: Record<string, PriceListItem>, item: PriceListItem) => {
            acc[item.id] = item;
            return acc;
          },
          {},
        );

        setOriginalRows(originals);
      } catch {
        setError("Something went wrong while loading price list");
        setPriceList(null);
        setPriceListSettingsDraft(createDefaultPriceListSettings());
        setRows([]);
        setDeliveryOnlyProducts([]);
        setOriginalRows({});
      } finally {
        setLoading(false);
      }
    }

    loadActivePriceList();
  }, [activePriceListSummary]);

  function updateRow(itemId: string, patch: Partial<EditableRow>) {
    setRows((current) =>
      current.map((row) =>
        row.id === itemId
          ? {
              ...row,
              ...patch,
              saved: false,
              error: null,
            }
          : row,
      ),
    );
  }

  function updateProductRows(productId: string, patch: Partial<EditableRow>) {
    setRows((current) =>
      current.map((row) =>
        row.productId != null && row.productId === productId
          ? {
              ...row,
              ...patch,
              saved: false,
              error: null,
            }
          : row,
      ),
    );
  }

  function openProductSettings(productId: string) {
    const row =
      rows.find((item) => item.productId === productId) ??
      deliveryOnlyProducts.find((item) => item.productId === productId);
    if (!row) return;

    setEditingProductId(productId);
    const productType = row.productType ?? "PHYSICAL";
    const hiddenFields = HIDDEN_PRODUCT_SETTING_FIELDS_BY_TYPE[productType];
    setProductSettingsDraft({
      ...buildProductSettingsDefaults(productType),
      productType,
      allowDeliveryTypes: row.allowDeliveryTypes ?? true,
      allowQuantity: hiddenFields.includes("allowQuantity")
        ? false
        : (row.allowQuantity ?? true),
      allowInstallOptions: row.allowInstallOptions ?? true,
      allowReturnOptions: row.allowReturnOptions ?? true,
      allowExtraServices: row.allowExtraServices ?? true,
      allowPeopleCount: false,
      allowHoursInput: hiddenFields.includes("allowHoursInput")
        ? false
        : (row.allowHoursInput ?? false),
      allowModelNumber: row.allowModelNumber ?? true,
      autoXtraPerPallet: hiddenFields.includes("autoXtraPerPallet")
        ? false
        : (row.autoXtraPerPallet ??
          buildProductSettingsDefaults(productType).autoXtraPerPallet),
      autoDeliveryPrice: normalizeProductAutoDeliveryPrice(
        row.autoDeliveryPrice,
      ),
      deliveryTypes: normalizeProductDeliveryTypes(row.deliveryTypes),
      customSections: normalizeProductCustomSections(row.customSections),
      weightClass: row.weightClass ?? null,
    });
    setProductSettingsError(null);
  }

  function updateDeliveryOnlyStatus(
    productId: string,
    patch: { saving?: boolean; saved?: boolean; error?: string | null },
  ) {
    setDeliveryOnlyStatus((current) => ({ ...current, [productId]: patch }));
  }

  // Only the name is edited inline; everything else (delivery-type prices…)
  // goes through the settings modal. Both save via the same settings route.
  async function saveDeliveryOnlyName(productId: string) {
    const name = deliveryOnlyNameDrafts[productId]?.trim();
    if (!priceList || name === undefined) return;

    if (!name) {
      updateDeliveryOnlyStatus(productId, { error: "Name is required" });
      return;
    }

    try {
      updateDeliveryOnlyStatus(productId, { saving: true });

      const res = await fetch(
        `/api/products/pricelists/${priceList.id}/products/${productId}/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        },
      );

      const data = await res.json();

      if (!res.ok || !data.ok) {
        updateDeliveryOnlyStatus(productId, {
          error: data.reason ?? "Failed to update product",
        });
        return;
      }

      setDeliveryOnlyProducts((current) =>
        current.map((item) =>
          item.productId === productId ? { ...item, productName: name } : item,
        ),
      );
      setDeliveryOnlyNameDrafts((current) => {
        const next = { ...current };
        delete next[productId];
        return next;
      });
      updateDeliveryOnlyStatus(productId, { saved: true });

      setTimeout(() => {
        setDeliveryOnlyStatus((current) => ({ ...current, [productId]: {} }));
      }, 1800);
    } catch {
      updateDeliveryOnlyStatus(productId, { error: "Something went wrong" });
    }
  }

  function closeProductSettings() {
    setEditingProductId(null);
    setProductSettingsDraft(null);
    setProductSettingsError(null);
  }

  async function saveProductSettings() {
    if (!editingProductId || !productSettingsDraft) return;

    const isOptionless = deliveryOnlyProducts.some(
      (item) => item.productId === editingProductId,
    );
    const row = rows.find((item) => item.productId === editingProductId);
    if (!row && !isOptionless) {
      setProductSettingsError("Could not find a row for this product");
      return;
    }

    try {
      setSavingProductSettings(true);
      setProductSettingsError(null);

      if (isOptionless && priceList) {
        const res = await fetch(
          `/api/products/pricelists/${priceList.id}/products/${editingProductId}/settings`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...productSettingsDraft,
              allowPeopleCount: false,
              deliveryTypes: normalizeProductDeliveryTypes(
                productSettingsDraft.deliveryTypes,
              ),
              customSections: normalizeProductCustomSections(
                productSettingsDraft.customSections,
              ),
            }),
          },
        );

        const data = await res.json();

        if (!res.ok || !data.ok) {
          setProductSettingsError(
            data.reason ?? "Failed to update product settings",
          );
          return;
        }

        setDeliveryOnlyProducts((current) =>
          current.map((item) =>
            item.productId === editingProductId && data.product
              ? { ...item, ...data.product, productId: item.productId, weightClass: productSettingsDraft.weightClass }
              : item,
          ),
        );
        closeProductSettings();
        return;
      }

      if (!row) return;

      const res = await fetch(
        `/api/products/pricelists/items/${row.id}/full`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...productSettingsDraft,
            allowPeopleCount: false,
            deliveryTypes: normalizeProductDeliveryTypes(
              productSettingsDraft.deliveryTypes,
            ),
            customSections: normalizeProductCustomSections(
              productSettingsDraft.customSections,
            ),
          }),
        },
      );

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setProductSettingsError(
          data.reason ?? "Failed to update product settings",
        );
        return;
      }

      const sharedPatch: Partial<EditableRow> = {
        productType: data.item.productType ?? productSettingsDraft.productType,
        allowDeliveryTypes:
          data.item.allowDeliveryTypes ?? productSettingsDraft.allowDeliveryTypes,
        allowQuantity:
          data.item.allowQuantity ?? productSettingsDraft.allowQuantity,
        allowInstallOptions:
          data.item.allowInstallOptions ??
          productSettingsDraft.allowInstallOptions,
        allowReturnOptions:
          data.item.allowReturnOptions ??
          productSettingsDraft.allowReturnOptions,
        allowExtraServices:
          data.item.allowExtraServices ??
          productSettingsDraft.allowExtraServices,
        allowPeopleCount: false,
        allowHoursInput:
          data.item.allowHoursInput ?? productSettingsDraft.allowHoursInput,
        allowModelNumber:
          data.item.allowModelNumber ?? productSettingsDraft.allowModelNumber,
        autoXtraPerPallet:
          data.item.autoXtraPerPallet ?? productSettingsDraft.autoXtraPerPallet,
        autoDeliveryPrice:
          data.item.autoDeliveryPrice ?? productSettingsDraft.autoDeliveryPrice,
        deliveryTypes:
          data.item.deliveryTypes ?? productSettingsDraft.deliveryTypes,
        customSections:
          data.item.customSections ?? productSettingsDraft.customSections,
        weightClass: data.item.weightClass ?? productSettingsDraft.weightClass,
      };

      setRows((current) =>
        current.map((item) =>
          item.productId === editingProductId
            ? {
                ...item,
                ...sharedPatch,
              }
            : item,
        ),
      );

      setOriginalRows((current) => {
        const next = { ...current };

        for (const [id, item] of Object.entries(next)) {
          if (item.productId === editingProductId) {
            next[id] = {
              ...item,
              ...sharedPatch,
            };
          }
        }

        return next;
      });

      closeProductSettings();
    } catch {
      setProductSettingsError("Something went wrong while updating settings");
    } finally {
      setSavingProductSettings(false);
    }
  }

  function updateDeliveryType(
    key: ProductDeliveryType["key"],
    patch: Partial<ProductDeliveryType>,
  ) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            deliveryTypes: current.deliveryTypes.map((item) =>
              item.key === key
                ? {
                    ...item,
                    ...patch,
                  }
                : item,
            ),
          }
        : current,
    );
  }

  function updateAutoDeliveryPrice(
    patch: Partial<ProductAutoDeliveryPrice>,
  ) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            autoDeliveryPrice: {
              ...current.autoDeliveryPrice,
              ...patch,
            },
          }
        : current,
    );
  }

  function addCustomSection(forDeliveryTypeKey?: DeliveryTypeKey) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: [
              ...current.customSections,
              {
                id: createDraftId("section"),
                title: "",
                usePrices: false,
                allowMultiple: true,
                allowDeselect: true,
                useAsReturnOptions: false,
                displayOnDeliveryTypes: forDeliveryTypeKey
                  ? [forDeliveryTypeKey]
                  : [DELIVERY_TYPES.INSTALL_ONLY],
                options: [
                  {
                    id: createDraftId("option"),
                    code: "",
                    label: "",
                    price: "0",
                    subcontractorPrice: "0",
                  },
                ],
              },
            ],
          }
        : current,
    );
  }

  function removeCustomSection(sectionId: string) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: current.customSections.filter(
              (section) => section.id !== sectionId,
            ),
          }
        : current,
    );
  }

  function updateCustomSection(
    sectionId: string,
    patch: Partial<ProductCustomSection>,
  ) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: current.customSections.map((section) =>
              section.id === sectionId
                ? {
                    ...section,
                    ...patch,
                  }
                : section,
            ),
          }
        : current,
    );
  }

  function toggleCustomSectionDisplayDeliveryType(
    sectionId: string,
    deliveryTypeKey: ProductDeliveryType["key"],
  ) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: current.customSections.map((section) => {
              if (section.id !== sectionId) {
                return section;
              }

              const currentKeys = section.displayOnDeliveryTypes;
              const nextKeys = currentKeys.includes(deliveryTypeKey)
                ? currentKeys.filter((key) => key !== deliveryTypeKey)
                : [...currentKeys, deliveryTypeKey];

              return {
                ...section,
                displayOnDeliveryTypes:
                  nextKeys.length > 0
                    ? nextKeys
                    : [DELIVERY_TYPES.INSTALL_ONLY],
              };
            }),
          }
        : current,
    );
  }

  function addCustomSectionOption(sectionId: string) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: current.customSections.map((section) =>
              section.id === sectionId
                ? {
                    ...section,
                    options: [
                      ...section.options,
                      {
                        id: createDraftId("option"),
                        code: "",
                        label: "",
                        price: "0",
                        subcontractorPrice: "0",
                      },
                    ],
                  }
                : section,
            ),
          }
        : current,
    );
  }

  function updateCustomSectionOption(
    sectionId: string,
    optionId: string,
    patch: Partial<ProductCustomSection["options"][number]>,
  ) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: current.customSections.map((section) =>
              section.id === sectionId
                ? {
                    ...section,
                    options: section.options.map((option) =>
                      option.id === optionId
                        ? {
                            ...option,
                            ...patch,
                          }
                        : option,
                    ),
                  }
                : section,
            ),
          }
        : current,
    );
  }

  function removeCustomSectionOption(sectionId: string, optionId: string) {
    setProductSettingsDraft((current) =>
      current
        ? {
            ...current,
            customSections: current.customSections.map((section) =>
              section.id === sectionId
                ? {
                    ...section,
                    options: section.options.filter(
                      (option) => option.id !== optionId,
                    ),
                  }
                : section,
            ),
          }
        : current,
    );
  }

  function isDirty(row: EditableRow) {
    const original = originalRows[row.id];
    if (!original) return false;

    const isSpecialRow =
      isReturnRow(row) || isXtraRow(row) || isExtraServiceRow(row);

    return (
      (!isSpecialRow && row.productName !== original.productName) ||
      (!isSpecialRow &&
        (row.productType ?? "PHYSICAL") !==
          (original.productType ?? "PHYSICAL")) ||
      (!isSpecialRow &&
        (row.allowQuantity ?? false) !== (original.allowQuantity ?? false)) ||
      (!isSpecialRow &&
        (row.allowInstallOptions ?? false) !==
          (original.allowInstallOptions ?? false)) ||
      (!isSpecialRow &&
        (row.allowReturnOptions ?? false) !==
          (original.allowReturnOptions ?? false)) ||
      (!isSpecialRow &&
        (row.allowExtraServices ?? false) !==
          (original.allowExtraServices ?? false)) ||
      (!isSpecialRow &&
        (row.allowPeopleCount ?? false) !==
          (original.allowPeopleCount ?? false)) ||
      (!isSpecialRow &&
        (row.allowHoursInput ?? false) !==
          (original.allowHoursInput ?? false)) ||
      (!isSpecialRow &&
        (row.allowModelNumber ?? false) !==
          (original.allowModelNumber ?? false)) ||
      row.customerPrice !== original.customerPrice ||
      row.subcontractorPrice !== original.subcontractorPrice ||
      row.isActive !== original.isActive ||
      row.optionCode !== original.optionCode ||
      (row.description ?? "") !== (original.description ?? "") ||
      (row.descriptionEn ?? "") !== (original.descriptionEn ?? "") ||
      (row.discountAmount ?? "") !== (original.discountAmount ?? "") ||
      (row.discountEndsAt ?? "") !== (original.discountEndsAt ?? "")
    );
  }

  function openPriceListSettings() {
    if (!priceList || !canEditActivePriceListSettings) return;
    setEditingPriceListName(activePriceListSummary?.name ?? priceList.name);
    setPriceListSettingsDraft(normalizePriceListSettings(priceList.settings));
    setEditingPriceListSettings(true);
  }

  function closePriceListSettings() {
    setEditingPriceListSettings(false);
  }

  // Keep the input text in step when the draft is (re)loaded.
  useEffect(() => {
    setIncludedKmText((current) =>
      normalizeIncludedKm(current) === priceListSettingsDraft.includedKm
        ? current
        : String(priceListSettingsDraft.includedKm),
    );
  }, [priceListSettingsDraft.includedKm]);

  function updatePriceListIncludedKm(value: string) {
    setIncludedKmText(value);
    const includedKm = normalizeIncludedKm(value);

    if (includedKm !== null) {
      setPriceListSettingsDraft((current) => ({ ...current, includedKm }));
    }
  }

  function updatePriceListChargeSetting(
    key: Exclude<keyof PriceListSettings, "deviations" | "deliveryOnly" | "weightClassPricing" | "includedKm">,
    field: "code" | "description" | "price" | "subcontractorPrice",
    value: string,
  ) {
    setPriceListSettingsDraft((current) => ({
      ...current,
      [key]: {
        ...current[key],
        [field]: value,
      },
    }));
  }

  function updatePriceListDeviationSetting(
    code: string,
    field: "price" | "subcontractorPrice",
    value: string,
  ) {
    setPriceListSettingsDraft((current) => {
      const currentSetting =
        current.deviations[code] ??
        createDefaultPriceListSettings().deviations[code];

      if (!currentSetting) {
        return current;
      }

      return {
        ...current,
        deviations: {
          ...current.deviations,
          [code]: {
            ...currentSetting,
            [field]: value,
          },
        },
      };
    });
  }

  async function savePriceListSettings() {
    if (!activePriceListSummary || savingPriceListSettings) return;

    const nextName = editingPriceListName.trim();

    if (canEditActivePriceListName && !nextName) {
      alert("Name is required");
      return;
    }

    try {
      setSavingPriceListSettings(true);

      const res = await fetch(
        `/api/products/pricelists/${activePriceListSummary.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...(canEditActivePriceListName ? { name: nextName } : {}),
            settings: normalizePriceListSettings(priceListSettingsDraft),
          }),
        },
      );

      const data = await res.json();

      if (!res.ok || !data.ok) {
        alert(data.message ?? data.reason ?? "Failed to save pricelist settings");
        return;
      }

      setPriceList((current) =>
        current
          ? {
              ...current,
              name:
                typeof data.priceList.name === "string"
                  ? data.priceList.name
                  : current.name,
              code:
                typeof data.priceList.code === "string"
                  ? data.priceList.code
                  : current.code,
              description:
                typeof data.priceList.description === "string"
                  ? data.priceList.description
                  : current.description,
              settings: normalizePriceListSettings(data.priceList.settings),
            }
          : current,
      );
      setPriceLists((current) =>
        current.map((item) =>
          item.id === data.priceList.id
            ? {
                ...item,
                name:
                  typeof data.priceList.name === "string"
                    ? data.priceList.name
                    : item.name,
                code:
                  typeof data.priceList.code === "string"
                    ? data.priceList.code
                    : item.code,
              }
            : item,
        ),
      );
      setEditingPriceListSettings(false);
    } catch {
      alert("Something went wrong while saving pricelist settings");
    } finally {
      setSavingPriceListSettings(false);
    }
  }

  async function createPriceList() {
    if (!priceList || creatingPriceList) return;

    try {
      setCreatingPriceList(true);

      const res = await fetch("/api/products/pricelists", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourcePriceListId: priceList.id,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        alert(data.reason ?? "Failed to create pricelist");
        return;
      }

      setPriceLists((current) => [...current, data.priceList]);
      setSelectedPriceListId(data.priceList.id);
    } catch {
      alert("Something went wrong while creating pricelist");
    } finally {
      setCreatingPriceList(false);
    }
  }

  async function saveRow(itemId: string) {
    const row = rows.find((item) => item.id === itemId);
    if (!row) return;

    const isReturn = isReturnRow(row);
    const isXtra = isXtraRow(row);
    const isExtraService = isExtraServiceRow(row);
    const isSpecialRow = isReturn || isXtra || isExtraService;

    const url = isSpecialRow
      ? `/api/products/pricelists/special-options/${itemId}`
      : `/api/products/pricelists/items/${itemId}/full`;

    if (!row.customerPrice.trim()) {
      updateRow(itemId, { error: "Customer price is required" });
      return;
    }

    if (!row.subcontractorPrice.trim()) {
      updateRow(itemId, { error: "Partner price is required" });
      return;
    }

    const customerNumber = Number(row.customerPrice);
    const subcontractorNumber = Number(row.subcontractorPrice);

    if (!Number.isFinite(customerNumber) || customerNumber < 0) {
      updateRow(itemId, { error: "Invalid customer price" });
      return;
    }

    if (!Number.isFinite(subcontractorNumber) || subcontractorNumber < 0) {
      updateRow(itemId, { error: "Invalid partner price" });
      return;
    }

    const body = {
      customerPrice: row.customerPrice,
      subcontractorPrice: row.subcontractorPrice,
      isActive: row.isActive,
      optionCode: row.optionCode,
      description: row.description,
      // Only website price lists edit this; leave other lists' rows untouched.
      ...(showEnglishDescription ? { descriptionEn: row.descriptionEn } : {}),
      discountAmount: row.discountAmount,
      discountEndsAt: row.discountEndsAt,
      category: isReturn
        ? "return"
        : isXtra
          ? "xtra"
          : isExtraService
            ? "extra_service"
            : row.category,
      ...(isSpecialRow ? {} : { productName: row.productName }),
      productType: row.productType,
      allowQuantity: row.allowQuantity,
      allowInstallOptions: row.allowInstallOptions,
      allowReturnOptions: row.allowReturnOptions,
      allowExtraServices: row.allowExtraServices,
      allowPeopleCount: row.allowPeopleCount,
      allowHoursInput: row.allowHoursInput,
      allowModelNumber: row.allowModelNumber,
    };

    try {
      updateRow(itemId, { saving: true, error: null, saved: false });

      const res = await fetch(url, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        updateRow(itemId, {
          saving: false,
          saved: false,
          error: data.reason ?? "Failed to update row",
        });
        return;
      }

      const nextItem: EditableRow = isSpecialRow
        ? {
            ...data.item,
            category: isReturn ? "return" : isXtra ? "xtra" : "extra_service",
            optionCode:
              data.item.optionCode ?? data.item.code ?? row.optionCode,
            optionLabel:
              data.item.optionLabel ?? data.item.label ?? row.optionLabel,
            productId: undefined,
            productOptionId: undefined,
            productName: undefined,
            productCode: undefined,
          }
        : {
            ...data.item,
          };

      setRows((current) =>
        current.map((item) =>
          item.id === itemId
            ? {
                ...nextItem,
                saving: false,
                saved: true,
                error: null,
              }
            : item,
        ),
      );

      setOriginalRows((current) => ({
        ...current,
        [itemId]: nextItem,
      }));

      setTimeout(() => {
        setRows((current) =>
          current.map((item) =>
            item.id === itemId ? { ...item, saved: false } : item,
          ),
        );
      }, 1800);
    } catch {
      updateRow(itemId, {
        saving: false,
        saved: false,
        error: "Something went wrong",
      });
    }
  }

  async function moveOption(itemId: string, direction: "up" | "down") {
    const row = rows.find((r) => r.id === itemId);
    if (!row?.productId || !row.productOptionId) return;

    const siblings = rows
      .filter((r) => r.productId === row.productId && r.productOptionId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const idx = siblings.findIndex((r) => r.id === itemId);
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;

    // Swap positions in the array, then assign fresh sequential sortOrders
    // to avoid equal-value no-op swaps (e.g. all new options start at sortOrder 999)
    const reordered = [...siblings];
    [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
    const updates = reordered.map((r, i) => ({ id: r.id, sortOrder: i }));

    setRows((current) =>
      current.map((r) => {
        const u = updates.find((x) => x.id === r.id);
        return u ? { ...r, sortOrder: u.sortOrder } : r;
      }),
    );

    const toSave = updates.filter((u) => {
      const original = siblings.find((s) => s.id === u.id);
      return original?.sortOrder !== u.sortOrder;
    });

    await Promise.all(
      toSave.map((u) =>
        fetch(`/api/products/pricelists/items/${u.id}/full`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: u.sortOrder }),
        }),
      ),
    );
  }

  async function addOption(productId: string) {
    if (!priceList) return;

    const res = await fetch(
      `/api/products/pricelists/${priceList.id}/products/${productId}/options`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          label: "Option",
          optionCode: "",
          category: "install",
          description: "",
        }),
      },
    );

    const data = await res.json();

    if (!res.ok || !data.ok) {
      alert("Failed to create option");
      return;
    }

    const newItem = data.item;

    setRows((prev) => [...prev, newItem]);

    setOriginalRows((prev) => ({
      ...prev,
      [newItem.id]: newItem,
    }));
  }

  async function addSpecialOption(
    type: "return" | "xtra" | "extra_service",
    overrides?: {
      code?: string;
      label?: string;
      description?: string;
    },
  ) {
    if (!priceList) return;

    const res = await fetch(
      `/api/products/pricelists/${priceList.id}/special-options`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type,
          code: overrides?.code,
          label: overrides?.label,
          description: overrides?.description,
        }),
      },
    );

    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok || !data?.ok) {
      alert(data?.reason ?? `Failed to create ${type} option`);
      return;
    }

    const newItem: EditableRow = {
      ...data.item,
      category:
        data.item.type === "return"
          ? OPTION_CATEGORIES.RETURN
          : data.item.type === "xtra"
            ? OPTION_CATEGORIES.XTRA
            : (data.item.category ?? null),
      productId: undefined,
      productOptionId: undefined,
      productName: undefined,
      productCode: undefined,
      optionLabel: data.item.label ?? null,
    };

    setRows((prev) => [...prev, newItem]);

    setOriginalRows((prev) => ({
      ...prev,
      [newItem.id]: newItem,
    }));
  }

  async function deleteRow(itemId: string) {
    const confirmed = window.confirm("Delete this option?");
    if (!confirmed) return;

    try {
      const item = rows.find((row) => row.id === itemId);
      if (!item) return;

      const isSpecialRow =
        isReturnRow(item) || isXtraRow(item) || isExtraServiceRow(item);

      const url = isSpecialRow
        ? `/api/products/pricelists/special-options/${itemId}`
        : `/api/products/pricelists/items/${itemId}`;

      const res = await fetch(url, {
        method: "DELETE",
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        alert(data.reason ?? "Failed to delete row");
        return;
      }

      setRows((current) => current.filter((item) => item.id !== itemId));

      setOriginalRows((current) => {
        const next = { ...current };
        delete next[itemId];
        return next;
      });
    } catch {
      alert("Something went wrong while deleting");
    }
  }

  async function addProduct() {
    if (!priceList) return;

    const res = await fetch(
      `/api/products/pricelists/${priceList.id}/products`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    const data = await res.json();

    if (!res.ok || !data.ok) {
      alert("Failed to create product");
      return;
    }

    if (data.deliveryOnlyProduct) {
      setDeliveryOnlyProducts((prev) => [...prev, data.deliveryOnlyProduct]);
      return;
    }

    const newItem = data.item;

    setRows((prev) => [...prev, newItem]);

    setOriginalRows((prev) => ({
      ...prev,
      [newItem.id]: newItem,
    }));
  }

  const normalRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          !isReturnRow(row) && !isXtraRow(row) && !isExtraServiceRow(row),
      ),
    [rows],
  );

  const returnRows = useMemo(
    () => rows.filter((row) => isReturnRow(row)),
    [rows],
  );

  const xtraRows = useMemo(() => rows.filter((row) => isXtraRow(row)), [rows]);
  const missingAutomaticXtraKinds = useMemo(() => {
    const presentKinds = new Set<AutomaticXtraKind>(
      xtraRows.map((row) => inferAutomaticXtraKind(row)),
    );

    return (["INDOOR", "FIRST_STEP"] as const).filter(
      (kind) => !presentKinds.has(kind),
    );
  }, [xtraRows]);

  const extraServiceRows = useMemo(
    () => rows.filter((row) => isExtraServiceRow(row)),
    [rows],
  );

  const groupedProducts = useMemo(() => {
    return Object.values(
      normalRows.reduce(
        (acc, item) => {
          if (!item.productId) return acc;

          const key = item.productId;

          if (!acc[key]) {
            acc[key] = {
              productId: item.productId,
              productName: item.productName ?? "",
              productCode: item.productCode ?? "",
              items: [],
            };
          }

          acc[key].items.push(item);
          return acc;
        },
        {} as Record<
          string,
          {
            productId: string;
            productName: string;
            productCode: string;
            items: EditableRow[];
          }
        >,
      ),
    );
  }, [normalRows]);

  const editingProductGroup = useMemo(
    () =>
      editingProductId
        ? groupedProducts.find((group) => group.productId === editingProductId) ??
          deliveryOnlyProducts.find(
            (product) => product.productId === editingProductId,
          ) ??
          null
        : null,
    [editingProductId, groupedProducts, deliveryOnlyProducts],
  );

  const hasAutomaticXtra = missingAutomaticXtraKinds.length === 0;
  const deliveryOnlyList = priceList?.settings.deliveryOnly ?? false;
  const groupedPriceLists = splitWebsitePriceLists(priceLists);
  const activeWebsitePriceListId =
    activePriceListSummary && isWebsitePriceList(activePriceListSummary.name)
      ? activePriceListSummary.id
      : null;

  if (loading) {
    return (
      <main className="w-full">
        <div className="mx-auto max-w-[1800] p-6 text-center">Loading...</div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="w-full">
        <div className="mx-auto max-w-[1800] p-6 text-center text-red-600">
          {error}
        </div>
      </main>
    );
  }

  return (
    <main className="w-full">
      <div className="mx-auto max-w-[1800]">
        <div className="mb-20">
          <h1 className="text-2xl font-bold text-center text-logoblue">
            Edit Prices
          </h1>
        </div>

        <div id="activeTab" className="w-full">
          <div className="max-w-[900] mx-auto flex justify-center items-center gap-3 mb-6 flex-wrap">
            {groupedPriceLists.regular.map((item) => {
              const isActive = activePriceListSummary?.id === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedPriceListId(item.id)}
                  className={`customButtonDefault ${
                    isActive
                      ? "bg-logoblue text-white! hover:text-logoblue!"
                      : "bg-white text-logoblue"
                  }`}
                >
                  {item.name}
                </button>
              );
            })}

            {groupedPriceLists.website.length > 0 && (
              <WebsitePriceListMenu
                priceLists={groupedPriceLists.website}
                activeId={activeWebsitePriceListId}
                onSelect={setSelectedPriceListId}
              />
            )}

            <button
              type="button"
              onClick={createPriceList}
              disabled={!priceList || creatingPriceList}
              className="customButtonDefault px-2.5!"
              title="Add pricelist"
            >
              {creatingPriceList ? "…" : "+"}
            </button>
            {activePriceListSummary && (
              <div className="flex justify-center items-center gap-2 flex-wrap">
                {canEditActivePriceListSettings && (
                  <button
                    type="button"
                    onClick={openPriceListSettings}
                    disabled={!priceList}
                    className="customButtonDefault"
                  >
                    Pricelist settings
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:pl-[50] lg:pr-[200] space-y-12">
          <section>
            {!deliveryOnlyList && (
              <div className="mb-4 flex flex-col items-start gap-3">
                <h2 className="text-xl font-bold text-logoblue">
                  Product Options
                </h2>
                <button
                  type="button"
                  onClick={addProduct}
                  className="customButtonEnabled"
                >
                  Add Product
                </button>
              </div>
            )}

            <div
              className={`w-full overflow-x-scroll scrollbar-always [-webkit-overflow-scrolling:touch]${
                deliveryOnlyList && groupedProducts.length === 0 ? " hidden" : ""
              }`}
            >
              <table className="min-w-full table-fixed border border-black/10">
                <thead className="bg-gray-100">
                  <tr className="text-left">
                    <th className="w-64 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Product
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Option Code
                    </th>
                    <th className="w-60 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Description
                    </th>
                    {showEnglishDescription && (
                      <th className="w-60 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                        Description (English)
                      </th>
                    )}
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Category
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Customer Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Partner Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount time
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Active
                    </th>
                    <th className="w-40 px-4 py-4 border-l border-black/10 bg-white text-logoBlue font-semibold text-center">
                      Update
                    </th>
                  </tr>
                </thead>

                {groupedProducts.map((group) => {
                  const sortedItems = [...group.items].sort((a, b) => a.sortOrder - b.sortOrder);
                  return (
                  <tbody key={group.productId} className="group">
                    {sortedItems.map((item, index) => {
                      const discountActive =
                        item.discountAmount &&
                        item.discountEndsAt &&
                        new Date(item.discountEndsAt) > new Date();

                      return (
                        <tr
                          key={item.id}
                          className="group relative align-middle [&>td:not(:last-child)]:border-b-2 [&>td:not(:last-child)]:border-logoblue/50"
                        >
                          {index === 0 && (
                            <td
                              rowSpan={sortedItems.length}
                              className="border-r border-logoblue/50 font-medium align-center relative before:content-[''] before:absolute before:top-0 before:bottom-0 before:left-[-100] before:w-[200] before:bg-transparent"
                            >
                              <div className="flex flex-col gap-3 p-3">
                                <input
                                  className="w-full text-center py-1 px-2 rounded focus:outline-none hover:bg-black/5"
                                  value={group.productName}
                                  onChange={(e) =>
                                    updateProductRows(group.productId, {
                                      productName: e.target.value,
                                    })
                                  }
                                />

                                <button
                                  type="button"
                                  onClick={() =>
                                    openProductSettings(group.productId)
                                  }
                                  className="customButtonDefault text-xs"
                                >
                                  Edit settings
                                </button>

                                <button
                                  type="button"
                                  title="Add option"
                                  onClick={() => addOption(group.productId)}
                                  className="w-full text-sm rounded-full border border-logoblue py-0.5 hover:text-white hover:bg-logoblue cursor-pointer transition-colors"
                                >
                                  + Add option
                                </button>
                              </div>
                            </td>
                          )}

                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.optionCode ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  optionCode: e.target.value
                                    .toUpperCase()
                                    .replace(/\s/g, ""),
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.description ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  description: e.target.value,
                                })
                              }
                            />
                          </td>

                          {showEnglishDescription && (
                            <td>
                              <input
                                className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                                value={item.descriptionEn ?? ""}
                                onChange={(e) =>
                                  updateRow(item.id, {
                                    descriptionEn: e.target.value,
                                  })
                                }
                              />
                            </td>
                          )}

                          <td>
                            <div className="flex items-center justify-center">
                              <p>Install</p>
                            </div>
                          </td>

                          <td>
                            <div className="flex items-center">
                              <input
                                type="number"
                                step="1"
                                min="0"
                                className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none text-center"
                                value={item.customerPrice ?? ""}
                                onChange={(e) =>
                                  updateRow(item.id, {
                                    customerPrice: e.target.value,
                                  })
                                }
                              />
                              {discountActive && (
                                <div className="text-sm mt-1 flex gap-2 items-center">
                                  <span className="text-red-600 font-semibold">
                                    {item.effectiveCustomerPrice}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>

                          <td>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.subcontractorPrice ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  subcontractorPrice: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              type="text"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.discountAmount ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  discountAmount: e.target.value,
                                })
                              }
                              placeholder='"%" or number'
                            />
                          </td>

                          <td>
                            <DatePicker
                              wide
                              clearable
                              value={item.discountEndsAt ?? ""}
                              onChange={(value) =>
                                updateRow(item.id, {
                                  discountEndsAt: value || null,
                                })
                              }
                              aria-label="Discount ends"
                              fieldClassName="w-full py-2 px-2 text-sm hover:bg-black/2 focus:outline-none"
                            />
                          </td>

                          <td>
                            <select
                              className="w-full py-2 px-2 hover:bg-black/2"
                              value={item.isActive ? "active" : "disabled"}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  isActive: e.target.value === "active",
                                })
                              }
                            >
                              <option value="active">Active</option>
                              <option value="disabled">Disabled</option>
                            </select>
                          </td>

                          <td className="align-middle border-l border-logoblue/20">
                            <div className="flex justify-between items-center w-full">
                              <div className="flex items-center gap-2 relative">
                                {isDirty(item) && (
                                  <button
                                    type="button"
                                    onClick={() => saveRow(item.id)}
                                    disabled={item.saving}
                                    className="customButtonEnabled"
                                  >
                                    {item.saving ? "Saving..." : "Update"}
                                  </button>
                                )}

                                {!isDirty(item) && item.saved && (
                                  <span className="text-sm text-green-600 font-medium">
                                    Saved
                                  </span>
                                )}

                                {!isDirty(item) && item.error && (
                                  <span className="text-sm text-red-600 font-medium">
                                    {item.error}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Move down"
                                  onClick={() => void moveOption(item.id, "down")}
                                  className={`px-1.5 py-1 rounded border transition-opacity cursor-pointer ${index < sortedItems.length - 1 ? "border-gray-300 text-gray-500 hover:bg-gray-100 opacity-0 group-hover:opacity-100" : "invisible"}`}
                                >
                                  ▼
                                </button>
                                <button
                                  type="button"
                                  title="Move up"
                                  onClick={() => void moveOption(item.id, "up")}
                                  className={`px-1.5 py-1 rounded border transition-opacity cursor-pointer ${index > 0 ? "border-gray-300 text-gray-500 hover:bg-gray-100 opacity-0 group-hover:opacity-100" : "invisible"}`}
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteRow(item.id)}
                                  className="px-3 py-1 rounded-md border border-red-600 text-red-600 hover:bg-red-600 hover:text-white transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  );
                })}
              </table>
            </div>

            {(deliveryOnlyList || deliveryOnlyProducts.length > 0) && (
              <div className={deliveryOnlyList ? "" : "mt-10"}>
                <div className="mb-4 flex flex-col items-start gap-3">
                  <h2 className="text-xl font-bold text-logoblue">
                    Delivery-only products
                  </h2>
                  <p className="text-sm text-black/60">
                    These products have no options — their prices are the
                    delivery type prices in Edit settings.
                  </p>
                  {deliveryOnlyList && (
                    <button
                      type="button"
                      onClick={addProduct}
                      className="customButtonEnabled"
                    >
                      Add Product
                    </button>
                  )}
                </div>

                <div className="w-full overflow-x-scroll scrollbar-always [-webkit-overflow-scrolling:touch]">
                  <table className="w-full border border-black/10">
                    <thead className="bg-gray-100">
                      <tr className="text-left">
                        <th className="px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                          Product
                        </th>
                        <th className="px-1 py-4 border bg-logoblue text-white font-semibold text-center">
                          Code
                        </th>
                        {/* w-full: the one column that takes the leftover width; the others stay content-sized. */}
                        <th className="w-full px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                          Delivery types (customer / partner)
                        </th>
                        <th className="w-50 min-w-50 px-4 py-4 border-l border-black/10 bg-white text-logoBlue font-semibold text-center">
                          Update
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {deliveryOnlyProducts.map((product) => {
                        const draft = deliveryOnlyNameDrafts[product.productId];
                        const status = deliveryOnlyStatus[product.productId];
                        const dirty =
                          draft !== undefined &&
                          draft.trim() !== product.productName;

                        return (
                          <tr
                            key={product.productId}
                            className="group relative align-middle [&>td:not(:last-child)]:border-b-2 [&>td:not(:last-child)]:border-logoblue/50"
                          >
                            <td className="border-r border-logoblue/50 font-medium align-center">
                              <div className="flex flex-col gap-3 p-3">
                                {/* The invisible copy of the name sizes the cell, so the
                                    column is as wide as its longest name + 4px each side. */}
                                <div className="relative">
                                  <span
                                    aria-hidden
                                    className="invisible block whitespace-pre px-1 py-1"
                                  >
                                    {(draft ?? product.productName) || " "}
                                  </span>
                                  <input
                                    className="absolute inset-0 w-full text-center px-1 py-1 rounded focus:outline-none hover:bg-black/5"
                                    value={draft ?? product.productName}
                                    onChange={(e) =>
                                      setDeliveryOnlyNameDrafts((current) => ({
                                        ...current,
                                        [product.productId]: e.target.value,
                                      }))
                                    }
                                  />
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    openProductSettings(product.productId)
                                  }
                                  className="customButtonDefault text-xs"
                                >
                                  Edit settings
                                </button>
                              </div>
                            </td>

                            <td className="px-1 text-center text-sm whitespace-nowrap">
                              {product.productCode}
                            </td>

                            <td className="p-3 text-sm whitespace-nowrap">
                              {product.deliveryTypes
                                .filter((type) => type.enabled)
                                .map((type) => (
                                  <div key={type.key}>
                                    {type.label}: {type.price} /{" "}
                                    {type.subcontractorPrice ?? "0"} kr
                                  </div>
                                ))}
                            </td>

                            <td className="align-middle border-l border-logoblue/20">
                              <div className="flex items-center gap-2 relative">
                                {dirty && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      saveDeliveryOnlyName(product.productId)
                                    }
                                    disabled={status?.saving}
                                    className="customButtonEnabled"
                                  >
                                    {status?.saving ? "Saving..." : "Update"}
                                  </button>
                                )}

                                {!dirty && status?.saved && (
                                  <span className="text-sm text-green-600 font-medium">
                                    Saved
                                  </span>
                                )}

                                {status?.error && (
                                  <span className="text-sm text-red-600 font-medium">
                                    {status.error}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          <section className="mt-10">
            <div className="mb-4 flex flex-col items-start gap-3">
              <h2 className="text-xl font-bold text-logoblue">
                Return Options
              </h2>
              <button
                type="button"
                onClick={() => addSpecialOption("return")}
                className="customButtonEnabled"
              >
                Add Option
              </button>
            </div>

            <div className="w-full overflow-x-scroll scrollbar-always [-webkit-overflow-scrolling:touch]">
              <table className="min-w-full table-fixed border border-black/10">
                <thead className="bg-gray-100">
                  <tr className="text-left">
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Option Code
                    </th>
                    <th className="w-60 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Description
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Category
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Customer Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Partner Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount time
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Active
                    </th>
                    <th className="w-40 px-4 py-4 border-l border-black/10 bg-white text-logoBlue font-semibold text-center">
                      Update
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {returnRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="px-4 py-6 text-center text-black/50"
                      >
                        No return options found.
                      </td>
                    </tr>
                  ) : (
                    returnRows.map((item) => {
                      const discountActive =
                        item.discountAmount &&
                        item.discountEndsAt &&
                        new Date(item.discountEndsAt) > new Date();

                      return (
                        <tr
                          key={item.id}
                          className="group relative align-middle [&>td:not(:last-child)]:border-b [&>td:not(:last-child)]:border-logoblue/20"
                        >
                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.optionCode ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  optionCode: e.target.value
                                    .toUpperCase()
                                    .replace(/\s/g, ""),
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.description ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  description: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <div className="flex items-center justify-center">
                              <p>{OPTION_CATEGORIES.RETURN}</p>
                            </div>
                          </td>

                          <td>
                            <div className="flex items-center">
                              <input
                                type="number"
                                step="1"
                                min="0"
                                className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none text-center"
                                value={item.customerPrice ?? ""}
                                onChange={(e) =>
                                  updateRow(item.id, {
                                    customerPrice: e.target.value,
                                  })
                                }
                              />
                              {discountActive && (
                                <div className="text-sm mt-1 flex gap-2 items-center">
                                  <span className="text-red-600 font-semibold">
                                    {item.effectiveCustomerPrice}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>

                          <td>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.subcontractorPrice ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  subcontractorPrice: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              type="text"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.discountAmount ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  discountAmount: e.target.value,
                                })
                              }
                              placeholder='"%" or number'
                            />
                          </td>

                          <td>
                            <DatePicker
                              wide
                              clearable
                              value={item.discountEndsAt ?? ""}
                              onChange={(value) =>
                                updateRow(item.id, {
                                  discountEndsAt: value || null,
                                })
                              }
                              aria-label="Discount ends"
                              fieldClassName="w-full py-2 px-2 text-sm hover:bg-black/2 focus:outline-none"
                            />
                          </td>

                          <td>
                            <select
                              className="w-full py-2 px-2 hover:bg-black/2"
                              value={item.isActive ? "active" : "disabled"}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  isActive: e.target.value === "active",
                                })
                              }
                            >
                              <option value="active">Active</option>
                              <option value="disabled">Disabled</option>
                            </select>
                          </td>

                          <td className="align-middle border-l border-logoblue/20">
                            <div className="flex justify-between items-center w-full">
                              <div className="flex items-center gap-2 relative">
                                {isDirty(item) && (
                                  <button
                                    type="button"
                                    onClick={() => saveRow(item.id)}
                                    disabled={item.saving}
                                    className="customButtonEnabled"
                                  >
                                    {item.saving ? "Saving..." : "Update"}
                                  </button>
                                )}

                                {!isDirty(item) && item.saved && (
                                  <span className="text-sm text-green-600 font-medium">
                                    Saved
                                  </span>
                                )}

                                {!isDirty(item) && item.error && (
                                  <span className="text-sm text-red-600 font-medium">
                                    {item.error}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center">
                                <button
                                  type="button"
                                  onClick={() => deleteRow(item.id)}
                                  className="px-3 py-1 rounded-md border border-red-600 text-red-600 hover:bg-red-600 hover:text-white transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-10">
            <div className="mb-4 flex flex-col items-start gap-3">
              <h2 className="text-xl font-bold text-logoblue">
                Utpakking / Demontering
              </h2>
              <button
                type="button"
                onClick={() => addSpecialOption("extra_service")}
                className="customButtonEnabled"
              >
                Add Option
              </button>
            </div>

            <div className="w-full overflow-x-scroll scrollbar-always [-webkit-overflow-scrolling:touch]">
              <table className="min-w-full table-fixed border border-black/10">
                <thead className="bg-gray-100">
                  <tr className="text-left">
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Option Code
                    </th>
                    <th className="w-60 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Description
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Category
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Customer Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Partner Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount time
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Active
                    </th>
                    <th className="w-40 px-4 py-4 border-l border-black/10 bg-white text-logoBlue font-semibold text-center">
                      Update
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {extraServiceRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="px-4 py-6 text-center text-black/50"
                      >
                        No utpakking / demontering options found.
                      </td>
                    </tr>
                  ) : (
                    extraServiceRows.map((item) => {
                      const discountActive =
                        item.discountAmount &&
                        item.discountEndsAt &&
                        new Date(item.discountEndsAt) > new Date();

                      return (
                        <tr
                          key={item.id}
                          className="group relative align-middle [&>td:not(:last-child)]:border-b [&>td:not(:last-child)]:border-logoblue/20"
                        >
                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.optionCode ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  optionCode: e.target.value
                                    .toUpperCase()
                                    .replace(/\s/g, ""),
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.description ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  description: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <div className="flex items-center justify-center">
                              <p>Extra service</p>
                            </div>
                          </td>

                          <td>
                            <div className="flex items-center">
                              <input
                                type="number"
                                step="1"
                                min="0"
                                className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none text-center"
                                value={item.customerPrice ?? ""}
                                onChange={(e) =>
                                  updateRow(item.id, {
                                    customerPrice: e.target.value,
                                  })
                                }
                              />
                              {discountActive && (
                                <div className="text-sm mt-1 flex gap-2 items-center">
                                  <span className="text-red-600 font-semibold">
                                    {item.effectiveCustomerPrice}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>

                          <td>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.subcontractorPrice ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  subcontractorPrice: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              type="text"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.discountAmount ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  discountAmount: e.target.value,
                                })
                              }
                              placeholder='"%" or number'
                            />
                          </td>

                          <td>
                            <DatePicker
                              wide
                              clearable
                              value={item.discountEndsAt ?? ""}
                              onChange={(value) =>
                                updateRow(item.id, {
                                  discountEndsAt: value || null,
                                })
                              }
                              aria-label="Discount ends"
                              fieldClassName="w-full py-2 px-2 text-sm hover:bg-black/2 focus:outline-none"
                            />
                          </td>

                          <td>
                            <select
                              className="w-full py-2 px-2 hover:bg-black/2"
                              value={item.isActive ? "active" : "disabled"}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  isActive: e.target.value === "active",
                                })
                              }
                            >
                              <option value="active">Active</option>
                              <option value="disabled">Disabled</option>
                            </select>
                          </td>

                          <td className="align-middle border-l border-logoblue/20">
                            <div className="flex justify-between items-center w-full">
                              <div className="flex items-center gap-2 relative">
                                {isDirty(item) && (
                                  <button
                                    type="button"
                                    onClick={() => saveRow(item.id)}
                                    disabled={item.saving}
                                    className="customButtonEnabled"
                                  >
                                    {item.saving ? "Saving..." : "Update"}
                                  </button>
                                )}

                                {!isDirty(item) && item.saved && (
                                  <span className="text-sm text-green-600 font-medium">
                                    Saved
                                  </span>
                                )}

                                {!isDirty(item) && item.error && (
                                  <span className="text-sm text-red-600 font-medium">
                                    {item.error}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center">
                                <button
                                  type="button"
                                  onClick={() => deleteRow(item.id)}
                                  className="px-3 py-1 rounded-md border border-red-600 text-red-600 hover:bg-red-600 hover:text-white transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-10">
            <div className="mb-4 flex flex-col items-start gap-3">
              <h2 className="text-xl font-bold text-logoblue">
                Automatic XTRA
              </h2>
              {!hasAutomaticXtra && (
                <button
                  type="button"
                  onClick={() => {
                    const nextKind = missingAutomaticXtraKinds[0];
                    if (!nextKind) return;

                    void addSpecialOption(
                      "xtra",
                      buildAutomaticXtraDraft(nextKind),
                    );
                  }}
                  className="customButtonEnabled"
                >
                  {missingAutomaticXtraKinds[0] === "FIRST_STEP"
                    ? "Add Automatic XTRA for Delivery"
                    : "Add Automatic XTRA for Innbæring"}
                </button>
              )}
            </div>

            <div className="w-full overflow-x-scroll scrollbar-always [-webkit-overflow-scrolling:touch]">
              <table className="min-w-full table-fixed border border-black/10">
                <thead className="bg-gray-100">
                  <tr className="text-left">
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Option Code
                    </th>
                    <th className="w-60 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Description
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Category
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Customer Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Partner Price
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Discount time
                    </th>
                    <th className="w-30 px-4 py-4 border bg-logoblue text-white font-semibold text-center">
                      Active
                    </th>
                    <th className="w-40 px-4 py-4 border-l border-black/10 bg-white text-logoBlue font-semibold text-center">
                      Update
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {xtraRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="px-4 py-6 text-center text-black/50"
                      >
                        No automatic XTRA option found.
                      </td>
                    </tr>
                  ) : (
                    xtraRows.map((item) => {
                      const discountActive =
                        item.discountAmount &&
                        item.discountEndsAt &&
                        new Date(item.discountEndsAt) > new Date();

                      return (
                        <tr
                          key={item.id}
                          className="group relative align-middle [&>td:not(:last-child)]:border-b [&>td:not(:last-child)]:border-logoblue/20"
                        >
                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.optionCode ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  optionCode: e.target.value
                                    .toUpperCase()
                                    .replace(/\s/g, ""),
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.description ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  description: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <div className="flex items-center justify-center">
                              <p>{OPTION_CODES.XTRA}</p>
                            </div>
                          </td>

                          <td>
                            <div className="flex items-center">
                              <input
                                type="number"
                                step="1"
                                min="0"
                                className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none text-center"
                                value={item.customerPrice ?? ""}
                                onChange={(e) =>
                                  updateRow(item.id, {
                                    customerPrice: e.target.value,
                                  })
                                }
                              />
                              {discountActive && (
                                <div className="text-sm mt-1 flex gap-2 items-center">
                                  <span className="text-red-600 font-semibold">
                                    {item.effectiveCustomerPrice}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>

                          <td>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.subcontractorPrice ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  subcontractorPrice: e.target.value,
                                })
                              }
                            />
                          </td>

                          <td>
                            <input
                              type="text"
                              className="w-full py-2 px-2 hover:bg-black/2 focus:outline-none"
                              value={item.discountAmount ?? ""}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  discountAmount: e.target.value,
                                })
                              }
                              placeholder='"%" or number'
                            />
                          </td>

                          <td>
                            <DatePicker
                              wide
                              clearable
                              value={item.discountEndsAt ?? ""}
                              onChange={(value) =>
                                updateRow(item.id, {
                                  discountEndsAt: value || null,
                                })
                              }
                              aria-label="Discount ends"
                              fieldClassName="w-full py-2 px-2 text-sm hover:bg-black/2 focus:outline-none"
                            />
                          </td>

                          <td>
                            <select
                              className="w-full py-2 px-2 hover:bg-black/2"
                              value={item.isActive ? "active" : "disabled"}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  isActive: e.target.value === "active",
                                })
                              }
                            >
                              <option value="active">Active</option>
                              <option value="disabled">Disabled</option>
                            </select>
                          </td>

                          <td className="align-middle border-l border-logoblue/20">
                            <div className="flex justify-between items-center w-full">
                              <div className="flex items-center gap-2 relative">
                                {isDirty(item) && (
                                  <button
                                    type="button"
                                    onClick={() => saveRow(item.id)}
                                    disabled={item.saving}
                                    className="customButtonEnabled"
                                  >
                                    {item.saving ? "Saving..." : "Update"}
                                  </button>
                                )}

                                {!isDirty(item) && item.saved && (
                                  <span className="text-sm text-green-600 font-medium">
                                    Saved
                                  </span>
                                )}

                                {!isDirty(item) && item.error && (
                                  <span className="text-sm text-red-600 font-medium">
                                    {item.error}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center"></div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {editingPriceListSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 shrink-0">
              <h2 className="text-lg font-bold text-logoblue">
                Pricelist settings
              </h2>
            </div>

            <div className="space-y-4 overflow-y-auto pr-2">
              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  Pricelist
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Name
                  </span>
                  <input
                    type="text"
                    value={editingPriceListName}
                    onChange={(e) => setEditingPriceListName(e.target.value)}
                    disabled={!canEditActivePriceListName}
                    className="customInput w-full disabled:cursor-not-allowed disabled:opacity-60"
                    placeholder="Pricelist name"
                  />
                </label>

                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={priceListSettingsDraft.deliveryOnly}
                    onChange={(e) =>
                      setPriceListSettingsDraft((current) => ({
                        ...current,
                        deliveryOnly: e.target.checked,
                      }))
                    }
                    className="background mt-0.5 h-4 w-4"
                  />
                  <span className="text-sm">
                    Delivery only
                    <span className="block text-xs text-black/60">
                      Products in this pricelist are priced by delivery type
                      only — no install options. Add Product then creates a
                      delivery-type product instead of an option.
                    </span>
                  </span>
                </label>
              </div>

              <WeightClassPricingSettings
                value={priceListSettingsDraft.weightClassPricing}
                onChange={(weightClassPricing) =>
                  setPriceListSettingsDraft((current) => ({ ...current, weightClassPricing }))
                }
              />

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  Extra pickup location
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.extraPickup.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraPickup",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.extraPickup.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraPickup",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.extraPickup.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraPickup",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.extraPickup.subcontractorPrice}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraPickup",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  Express delivery
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.expressDelivery.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "expressDelivery",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.expressDelivery.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "expressDelivery",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.expressDelivery.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "expressDelivery",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={
                      priceListSettingsDraft.expressDelivery.subcontractorPrice
                    }
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "expressDelivery",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  XTRA pallet
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.xtraPallet.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "xtraPallet",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.xtraPallet.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "xtraPallet",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.xtraPallet.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "xtraPallet",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.xtraPallet.subcontractorPrice}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "xtraPallet",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  KM price (over included km, up to 100 km)
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Included km (free up to)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={includedKmText}
                    onChange={(e) => updatePriceListIncludedKm(e.target.value)}
                    onBlur={() =>
                      setIncludedKmText(String(priceListSettingsDraft.includedKm))
                    }
                    className="customInput w-full"
                    placeholder="20"
                  />
                  <span className="mt-1 block text-xs text-black/60">
                    Default for every user on this price list. A user can
                    have their own value in User management. Saved orders keep
                    the value they were priced with.
                  </span>
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.kmFrom21.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmFrom21",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.kmFrom21.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmFrom21",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.kmFrom21.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmFrom21",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price per km"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.kmFrom21.subcontractorPrice}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmFrom21",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price per km"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  KM over 100 km
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.kmOver100.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmOver100",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.kmOver100.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmOver100",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.kmOver100.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmOver100",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price per km"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.kmOver100.subcontractorPrice}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "kmOver100",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price per km"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  Extra work fee (per started 20 min)
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.extraWork.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraWork",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.extraWork.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraWork",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price per block
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.extraWork.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraWork",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price per 20 min block"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price per block
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.extraWork.subcontractorPrice}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "extraWork",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price per 20 min block"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  Fee for adding to order
                </h3>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Code
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.addToOrder.code}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "addToOrder",
                        "code",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Code"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Description
                  </span>
                  <input
                    type="text"
                    value={priceListSettingsDraft.addToOrder.description}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "addToOrder",
                        "description",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Description"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.addToOrder.price}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "addToOrder",
                        "price",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Price"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Partner price
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={priceListSettingsDraft.addToOrder.subcontractorPrice}
                    onChange={(e) =>
                      updatePriceListChargeSetting(
                        "addToOrder",
                        "subcontractorPrice",
                        e.target.value,
                      )
                    }
                    className="customInput w-full"
                    placeholder="Partner price"
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-black/10 p-4">
                <h3 className="text-sm font-semibold text-logoblue">
                  Bomtur / deviation prices
                </h3>

                <div className="space-y-3">
                  {DEVIATION_FEE_OPTIONS.map((option) => {
                    const setting =
                      priceListSettingsDraft.deviations[option.code] ??
                      createDefaultPriceListSettings().deviations[option.code];

                    return (
                      <div
                        key={option.code}
                        className="rounded-md border border-black/10 p-3"
                      >
                        <div className="mb-3">
                          <p className="text-sm font-semibold text-black/80">
                            {option.code}
                          </p>
                          <p className="text-xs text-black/60">
                            {option.englishLabel}
                          </p>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-sm font-medium text-black/80">
                              Price
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={setting?.price ?? String(option.price)}
                              onChange={(e) =>
                                updatePriceListDeviationSetting(
                                  option.code,
                                  "price",
                                  e.target.value,
                                )
                              }
                              className="customInput w-full"
                              placeholder="Price"
                            />
                          </label>

                          <label className="block">
                            <span className="mb-1 block text-sm font-medium text-black/80">
                              Partner price
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={
                                setting?.subcontractorPrice ??
                                String(option.subcontractorPrice)
                              }
                              onChange={(e) =>
                                updatePriceListDeviationSetting(
                                  option.code,
                                  "subcontractorPrice",
                                  e.target.value,
                                )
                              }
                              className="customInput w-full"
                              placeholder="Partner price"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-sm text-black/60">
                Product delivery type prices are edited per product.
              </p>
            </div>

            <div className="mt-6 flex shrink-0 justify-end gap-2 border-t border-black/10 pt-4">
              <button
                type="button"
                onClick={closePriceListSettings}
                disabled={savingPriceListSettings}
                className="customButtonDefault"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePriceListSettings}
                disabled={savingPriceListSettings}
                className="customButtonEnabled"
              >
                {savingPriceListSettings ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingProductGroup && productSettingsDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 shrink-0">
              <h2 className="text-lg font-bold text-logoblue">
                Edit - {editingProductGroup.productName || "Unnamed product"}
              </h2>
            </div>

            <div className="space-y-4 overflow-y-auto pr-2">
              <div className="customContainer space-y-4 p-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-black/80">
                    Product type
                  </span>
                  <select
                    value={productSettingsDraft.productType}
                    onChange={(e) =>
                      setProductSettingsDraft(
                        buildProductSettingsDefaults(
                          e.target.value as "PHYSICAL" | "PALLET" | "LABOR",
                        ),
                      )
                    }
                    className="customInput w-full"
                  >
                    <option value="PHYSICAL">Physical</option>
                    <option value="PALLET">Pallet</option>
                    <option value="LABOR">Labor</option>
                  </select>
                </label>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {getVisibleProductSettingFields(productSettingsDraft.productType).map(({ key, label }) => (
                    <label
                      key={key}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="checkbox"
                        checked={productSettingsDraft[key]}
                        onChange={(e) =>
                          setProductSettingsDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  [key]: e.target.checked,
                                }
                              : current,
                          )
                        }
                        className="background h-4 w-4"
                      />
                      <span className="text-sm">{label}</span>
                    </label>
                  ))}
                </div>

                {!productSettingsDraft.allowDeliveryTypes && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-black/60 uppercase tracking-wide">Features</div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {GLOBAL_FEATURE_FIELDS.map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={productSettingsDraft[key]}
                            onChange={(e) =>
                              setProductSettingsDraft((current) =>
                                current ? { ...current, [key]: e.target.checked } : current,
                              )
                            }
                            className="background h-4 w-4"
                          />
                          <span className="text-sm">{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <label className="customContainer block p-3">
                <span className="mb-1 block text-sm font-semibold text-black/80">Weight class</span>
                <select
                  value={productSettingsDraft.weightClass ?? ""}
                  onChange={(e) =>
                    setProductSettingsDraft((current) =>
                      current ? { ...current, weightClass: normalizeWeightClass(e.target.value) } : current,
                    )
                  }
                  className="customInput w-full"
                >
                  <option value="">Not set (counts as light)</option>
                  {WEIGHT_CLASSES.map((weightClass) => (
                    <option key={weightClass} value={weightClass}>
                      {WEIGHT_CLASS_LABELS[weightClass].en} ({WEIGHT_CLASS_LABELS[weightClass].range})
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-black/60">
                  Sets the website return price and no-lift floor price (see the pricelist&apos;s weight classes).
                </span>
              </label>

              <details className="customContainer p-3" open>
                <summary className="cursor-pointer text-sm font-semibold text-black/80">
                  Auto add delivery price
                </summary>

                <div className="mt-3 space-y-3">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={productSettingsDraft.autoDeliveryPrice.enabled}
                      onChange={(e) =>
                        updateAutoDeliveryPrice({
                          enabled: e.target.checked,
                        })
                      }
                      className="background h-4 w-4"
                    />
                    <span className="text-sm">Auto add delivery price</span>
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={
                        productSettingsDraft.autoDeliveryPrice.includeInXtraLogic
                      }
                      onChange={(e) =>
                        updateAutoDeliveryPrice({
                          includeInXtraLogic: e.target.checked,
                        })
                      }
                      className="background h-4 w-4"
                    />
                    <span className="text-sm">Replace with XTRA when applicable</span>
                  </label>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={productSettingsDraft.autoDeliveryPrice.code}
                      onChange={(e) =>
                        updateAutoDeliveryPrice({ code: e.target.value })
                      }
                      className="customInput w-full"
                      placeholder="Code"
                    />
                    <input
                      type="text"
                      value={productSettingsDraft.autoDeliveryPrice.label}
                      onChange={(e) =>
                        updateAutoDeliveryPrice({ label: e.target.value })
                      }
                      className="customInput w-full"
                      placeholder="Name"
                    />
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={productSettingsDraft.autoDeliveryPrice.price}
                      onChange={(e) =>
                        updateAutoDeliveryPrice({ price: e.target.value })
                      }
                      className="customInput w-full"
                      placeholder="Price"
                    />
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={
                        productSettingsDraft.autoDeliveryPrice
                          .subcontractorPrice
                      }
                      onChange={(e) =>
                        updateAutoDeliveryPrice({
                          subcontractorPrice: e.target.value,
                        })
                      }
                      className="customInput w-full"
                      placeholder="Partner price"
                    />
                  </div>
                </div>
              </details>

              {productSettingsDraft.allowDeliveryTypes && (
                <details className="customContainer p-3" open>
                  <summary className="cursor-pointer text-sm font-semibold text-black/80">
                    Delivery types
                  </summary>

                  <div className="mt-3 space-y-3">
                    {productSettingsDraft.deliveryTypes.map((deliveryType) => {
                      const dtSections = productSettingsDraft.customSections.filter(
                        (s) => s.displayOnDeliveryTypes.includes(deliveryType.key),
                      );
                      return (
                        <div key={deliveryType.key} className={`space-y-3 rounded-lg border border-black/10 p-4 transition-opacity${deliveryType.enabled ? "" : " opacity-40"}`}>
                          <div className="flex items-end justify-between gap-2">
                            <label className="block flex-1">
                              <span className="mb-1 block text-xs font-medium text-black/70">Name</span>
                              <input
                                type="text"
                                value={deliveryType.label}
                                onChange={(e) =>
                                  updateDeliveryType(deliveryType.key, { label: e.target.value })
                                }
                                className="customInput w-full text-sm font-semibold"
                                placeholder={getDeliveryTypeEditorTitle(deliveryType.key)}
                              />
                            </label>
                            <label className="flex shrink-0 items-center gap-2 pb-2">
                              <input
                                type="checkbox"
                                checked={deliveryType.enabled}
                                onChange={(e) =>
                                  updateDeliveryType(deliveryType.key, { enabled: e.target.checked })
                                }
                                className="background h-4 w-4"
                              />
                              <span className="text-xs text-black/60">Enabled</span>
                            </label>
                          </div>

                          <div
                            className={
                              supportsXtraPrice(deliveryType.key)
                                ? "grid grid-cols-1 gap-2 sm:grid-cols-5"
                                : "grid grid-cols-1 gap-2 sm:grid-cols-3"
                            }
                          >
                            <label className="block">
                              <span className="mb-1 block text-xs font-medium text-black/70">Code</span>
                              <input
                                type="text"
                                value={deliveryType.code}
                                onChange={(e) =>
                                  updateDeliveryType(deliveryType.key, { code: e.target.value })
                                }
                                className="customInput w-full"
                                placeholder="Code"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs font-medium text-black/70">Client price</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={deliveryType.price}
                                onChange={(e) =>
                                  updateDeliveryType(deliveryType.key, { price: e.target.value })
                                }
                                className="customInput w-full"
                                placeholder={getDeliveryTypePricePlaceholder(deliveryType.key)}
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs font-medium text-black/70">Partner price</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={deliveryType.subcontractorPrice}
                                onChange={(e) =>
                                  updateDeliveryType(deliveryType.key, { subcontractorPrice: e.target.value })
                                }
                                className="customInput w-full"
                                placeholder="Partner price"
                              />
                            </label>
                            {supportsXtraPrice(deliveryType.key) && (
                              <>
                                <label className="block">
                                  <span className="mb-1 block text-xs font-medium text-black/70">XTRA client price</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={deliveryType.xtraPrice}
                                    onChange={(e) =>
                                      updateDeliveryType(deliveryType.key, { xtraPrice: e.target.value })
                                    }
                                    className="customInput w-full"
                                    placeholder={getDeliveryTypeXtraPlaceholder(deliveryType.key)}
                                  />
                                </label>
                                <label className="block">
                                  <span className="mb-1 block text-xs font-medium text-black/70">XTRA partner price</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={deliveryType.xtraSubcontractorPrice}
                                    onChange={(e) =>
                                      updateDeliveryType(deliveryType.key, { xtraSubcontractorPrice: e.target.value })
                                    }
                                    className="customInput w-full"
                                    placeholder="XTRA partner price"
                                  />
                                </label>
                              </>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {DELIVERY_TYPE_FEATURE_FLAGS.map(({ key, label }) => (
                              <label key={key} className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={deliveryType[key]}
                                  onChange={(e) =>
                                    updateDeliveryType(deliveryType.key, { [key]: e.target.checked })
                                  }
                                  className="background h-4 w-4"
                                />
                                <span className="text-xs">{label}</span>
                              </label>
                            ))}
                          </div>

                          {dtSections.length > 0 && (
                            <div className="space-y-3">
                              {dtSections.map((section) => (
                                <div key={section.id} className="customContainer p-3">
                                  <div className="mb-3 flex items-center justify-between gap-2">
                                    <h4 className="text-sm font-semibold text-black/80">
                                      Custom section
                                    </h4>
                                    <button
                                      type="button"
                                      onClick={() => removeCustomSection(section.id)}
                                      className="customButtonDefault text-xs"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                  <div className="space-y-3">
                                    <label className="block">
                                      <span className="mb-1 block text-xs font-medium text-black/70">Title</span>
                                      <input
                                        type="text"
                                        value={section.title}
                                        onChange={(e) => updateCustomSection(section.id, { title: e.target.value })}
                                        className="customInput w-full"
                                        placeholder="Example: Wall type"
                                      />
                                    </label>
                                    <label className="flex items-center gap-2">
                                      <input type="checkbox" checked={section.usePrices}
                                        onChange={(e) => updateCustomSection(section.id, { usePrices: e.target.checked })}
                                        className="customInput h-4 w-4" />
                                      <span className="text-sm">Use prices</span>
                                    </label>
                                    <label className="flex items-center gap-2">
                                      <input type="checkbox" checked={section.allowMultiple}
                                        onChange={(e) => updateCustomSection(section.id, { allowMultiple: e.target.checked })}
                                        className="customInput h-4 w-4" />
                                      <span className="text-sm">Allow multiple selections</span>
                                    </label>
                                    {!section.allowMultiple && (
                                      <>
                                        <label className="flex items-center gap-2">
                                          <input type="checkbox" checked={section.allowDeselect}
                                            onChange={(e) => updateCustomSection(section.id, { allowDeselect: e.target.checked })}
                                            className="customInput h-4 w-4" />
                                          <span className="text-sm">Allow deselect</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                          <input type="checkbox" checked={section.useAsReturnOptions}
                                            onChange={(e) => updateCustomSection(section.id, { useAsReturnOptions: e.target.checked })}
                                            className="customInput h-4 w-4" />
                                          <span className="text-sm">Use as return options</span>
                                        </label>
                                      </>
                                    )}
                                    <div className="space-y-2">
                                      {section.options.map((option) => (
                                        <div key={option.id}
                                          className={section.usePrices
                                            ? "grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_110px_110px_auto]"
                                            : "grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_auto]"}
                                        >
                                          <input type="text" value={option.code}
                                            onChange={(e) => updateCustomSectionOption(section.id, option.id, { code: e.target.value })}
                                            className="customInput w-full" placeholder="Code (optional)" />
                                          <input type="text" value={option.label}
                                            onChange={(e) => updateCustomSectionOption(section.id, option.id, { label: e.target.value })}
                                            className="customInput w-full" placeholder="Option label" />
                                          {section.usePrices && (
                                            <>
                                              <input type="number" min="0" step="1" value={option.price}
                                                onChange={(e) => updateCustomSectionOption(section.id, option.id, { price: e.target.value })}
                                                className="customInput w-full" placeholder="Price" />
                                              <input type="number" min="0" step="1" value={option.subcontractorPrice}
                                                onChange={(e) => updateCustomSectionOption(section.id, option.id, { subcontractorPrice: e.target.value })}
                                                className="customInput w-full" placeholder="Sub price" />
                                            </>
                                          )}
                                          <button type="button"
                                            onClick={() => removeCustomSectionOption(section.id, option.id)}
                                            className="customButtonDefault text-xs">Remove</button>
                                        </div>
                                      ))}
                                    </div>
                                    <button type="button"
                                      onClick={() => addCustomSectionOption(section.id)}
                                      className="customButtonDefault text-xs">Add option</button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => addCustomSection(deliveryType.key)}
                            className="customButtonDefault text-xs"
                          >
                            + Add custom section
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}

              {!productSettingsDraft.allowDeliveryTypes && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-black/80">
                      Custom sections
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => addCustomSection()}
                    className="customButtonDefault text-xs"
                  >
                    Add custom section
                  </button>
                </div>

                {productSettingsDraft.customSections.length === 0 ? (
                  <div className="customContainer text-sm text-black/50">
                    No custom sections added.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {productSettingsDraft.customSections.map((section) => (
                      <div key={section.id} className="customContainer p-3">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-black/80">
                            Custom section
                          </h4>
                          <button
                            type="button"
                            onClick={() => removeCustomSection(section.id)}
                            className="customButtonDefault text-xs"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="space-y-3">
                          <label className="block">
                            <span className="mb-1 block text-xs font-medium text-black/70">
                              Title
                            </span>
                            <input
                              type="text"
                              value={section.title}
                              onChange={(e) =>
                                updateCustomSection(section.id, {
                                  title: e.target.value,
                                })
                              }
                              className="customInput w-full"
                              placeholder="Example: Wall type"
                            />
                          </label>

                          {productSettingsDraft.allowDeliveryTypes && (
                            <div className="customContainer">
                              <div className="mb-2 text-xs font-medium text-black/70">
                                Display when delivery type is
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {productSettingsDraft.deliveryTypes.map(
                                  (deliveryType) => (
                                    <label
                                      key={deliveryType.key}
                                      className="flex items-center gap-2"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={section.displayOnDeliveryTypes.includes(
                                          deliveryType.key,
                                        )}
                                        onChange={() =>
                                          toggleCustomSectionDisplayDeliveryType(
                                            section.id,
                                            deliveryType.key,
                                          )
                                        }
                                        className="customInput h-4 w-4"
                                      />
                                      <span className="text-sm">
                                        {deliveryType.label.trim() ||
                                          getDeliveryTypeEditorTitle(
                                            deliveryType.key,
                                          )}
                                      </span>
                                    </label>
                                  ),
                                )}
                              </div>
                            </div>
                          )}

                          <label className="flex items-center gap-2 customContainer">
                            <input
                              type="checkbox"
                              checked={section.usePrices}
                              onChange={(e) =>
                                updateCustomSection(section.id, {
                                  usePrices: e.target.checked,
                                })
                              }
                              className="customInput h-4 w-4"
                            />
                            <span className="text-sm">Use prices</span>
                          </label>

                          <label className="flex items-center gap-2 customContainer">
                            <input
                              type="checkbox"
                              checked={section.allowMultiple}
                              onChange={(e) =>
                                updateCustomSection(section.id, {
                                  allowMultiple: e.target.checked,
                                })
                              }
                              className="customInput h-4 w-4"
                            />
                            <span className="text-sm">Allow multiple selections</span>
                          </label>

                          {!section.allowMultiple && (
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={section.allowDeselect}
                                onChange={(e) =>
                                  updateCustomSection(section.id, {
                                    allowDeselect: e.target.checked,
                                  })
                                }
                                className="customInput h-4 w-4"
                              />
                              <span className="text-sm">Allow deselect</span>
                            </label>
                          )}

                          {!section.allowMultiple && (
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={section.useAsReturnOptions}
                                onChange={(e) =>
                                  updateCustomSection(section.id, {
                                    useAsReturnOptions: e.target.checked,
                                  })
                                }
                                className="customInput h-4 w-4"
                              />
                              <span className="text-sm">Use as return options</span>
                            </label>
                          )}

                          <div className="space-y-2">
                            {section.options.map((option) => (
                              <div
                                key={option.id}
                                className={
                                  section.usePrices
                                    ? "grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_110px_110px_auto]"
                                    : "grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_auto]"
                                }
                              >
                                <input
                                  type="text"
                                  value={option.code}
                                  onChange={(e) =>
                                    updateCustomSectionOption(
                                      section.id,
                                      option.id,
                                      {
                                        code: e.target.value,
                                      },
                                    )
                                  }
                                  className="customInput w-full"
                                  placeholder="Code (optional)"
                                />
                                <input
                                  type="text"
                                  value={option.label}
                                  onChange={(e) =>
                                    updateCustomSectionOption(
                                      section.id,
                                      option.id,
                                      {
                                        label: e.target.value,
                                      },
                                    )
                                  }
                                  className="customInput w-full"
                                  placeholder="Option label"
                                />
                                {section.usePrices && (
                                  <>
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={option.price}
                                      onChange={(e) =>
                                        updateCustomSectionOption(
                                          section.id,
                                          option.id,
                                          {
                                            price: e.target.value,
                                          },
                                        )
                                      }
                                      className="customInput w-full"
                                      placeholder="Price"
                                    />
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={option.subcontractorPrice}
                                      onChange={(e) =>
                                        updateCustomSectionOption(
                                          section.id,
                                          option.id,
                                          {
                                            subcontractorPrice: e.target.value,
                                          },
                                        )
                                      }
                                      className="customInput w-full"
                                      placeholder="Sub price"
                                    />
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeCustomSectionOption(
                                      section.id,
                                      option.id,
                                    )
                                  }
                                  className="customButtonDefault text-xs"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => addCustomSectionOption(section.id)}
                            className="customButtonDefault text-xs"
                          >
                            Add option
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

              {productSettingsError && (
                <p className="text-sm text-red-600">{productSettingsError}</p>
              )}
            </div>

            <div className="mt-6 flex shrink-0 justify-end gap-2 border-t border-black/10 pt-4">
              <button
                type="button"
                onClick={closeProductSettings}
                disabled={savingProductSettings}
                className="customButtonDefault"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveProductSettings}
                disabled={savingProductSettings}
                className="customButtonEnabled"
              >
                {savingProductSettings ? "Updating..." : "Update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
