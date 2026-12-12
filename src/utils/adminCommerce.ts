export type TunisiaPriceParseResult =
  | { kind: "empty"; value: null }
  | { kind: "valid"; value: number }
  | { kind: "invalid"; message: string };

export type OrderFlowSnapshot = {
  market?: string | null;
  deliveryType?: string | null;
  paymentMethod?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
  shippingStatus?: string | null;
};

export type OrderCapabilities = {
  isTunisiaCod: boolean;
  canValidate: boolean;
  canPrepare: boolean;
  canShip: boolean;
  canDeliver: boolean;
  canMarkPaid: boolean;
  canFailDelivery: boolean;
  canConfirmReturn: boolean;
  canCancel: boolean;
};

const knownOrderStatuses = new Set([
  "Pending",
  "Confirmed",
  "Validated",
  "Preparing",
  "Shipped",
  "Delivered",
  "DeliveryFailed",
  "Cancelled",
]);

const knownPaymentStatuses = new Set([
  "Unpaid",
  "AwaitingBankTransfer",
  "Paid",
  "Failed",
  "Refunded",
]);

const knownShippingStatuses = new Set([
  "NotShipped",
  "Preparing",
  "Shipped",
  "Delivered",
  "DeliveryFailed",
  "Returned",
]);

export const orderStatusLabels: Record<string, string> = {
  Pending: "En attente",
  Confirmed: "Confirmée",
  Validated: "Validée",
  Preparing: "En préparation",
  Shipped: "Expédiée",
  Delivered: "Livrée",
  DeliveryFailed: "Échec de livraison",
  Cancelled: "Annulée",
};

export const paymentStatusLabels: Record<string, string> = {
  Unpaid: "Non payé",
  AwaitingBankTransfer: "Virement attendu",
  Paid: "Payé",
  Failed: "Échec du paiement",
  Refunded: "Remboursé",
};

export const shippingStatusLabels: Record<string, string> = {
  NotShipped: "Non expédiée",
  Preparing: "Préparation",
  Shipped: "Expédiée",
  Delivered: "Livrée",
  DeliveryFailed: "Échec de livraison",
  Returned: "Retournée",
};

export const paymentMethodLabels: Record<string, string> = {
  CashOnDelivery: "Paiement à la livraison",
  Online: "Paiement en ligne",
  BankTransferIban: "Virement bancaire IBAN",
  BankTransferRib: "Virement bancaire RIB",
};

export function parseTunisiaPriceInput(rawValue: string): TunisiaPriceParseResult {
  const normalized = rawValue.trim().replace(/\s/g, "").replace(",", ".");

  if (!normalized) return { kind: "empty", value: null };

  if (!/^\d+(?:\.\d{1,3})?$/.test(normalized)) {
    return {
      kind: "invalid",
      message: "Le prix tunisien doit contenir au maximum trois décimales.",
    };
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) {
    return {
      kind: "invalid",
      message: "Le prix tunisien doit être strictement positif.",
    };
  }

  return { kind: "valid", value };
}

export function formatAdminMoney(
  amount: number | null | undefined,
  currency?: string | null
) {
  const safeAmount = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  const normalizedCurrency = (currency || "EUR").toUpperCase();

  if (normalizedCurrency === "TND") {
    return `${new Intl.NumberFormat("fr-FR", {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(safeAmount)} DT`;
  }

  if (normalizedCurrency === "EUR") {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  }

  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: normalizedCurrency,
    maximumFractionDigits: 3,
  }).format(safeAmount);
}

export function hasTunisiaPriceContract(product: object | null | undefined) {
  return Boolean(product && Object.prototype.hasOwnProperty.call(product, "prixT"));
}

export function isTunisiaCodOrder(order: OrderFlowSnapshot) {
  return (
    order.market === "Tunisia" &&
    order.deliveryType === "DomesticDelivery" &&
    order.paymentMethod === "CashOnDelivery"
  );
}

export function getOrderMarketLabel(order: OrderFlowSnapshot) {
  if (isTunisiaCodOrder(order)) return "Tunisie";
  if (order.market === "International") return "International";
  return "International (historique)";
}

export function getOrderCapabilities(order: OrderFlowSnapshot): OrderCapabilities {
  const isTunisiaCod = isTunisiaCodOrder(order);
  const status = order.status || "";
  const paymentStatus = order.paymentStatus || "";
  const shippingStatus = order.shippingStatus || "";
  const knownState =
    knownOrderStatuses.has(status) &&
    knownPaymentStatuses.has(paymentStatus) &&
    knownShippingStatuses.has(shippingStatus);

  if (!knownState) {
    return {
      isTunisiaCod,
      canValidate: false,
      canPrepare: false,
      canShip: false,
      canDeliver: false,
      canMarkPaid: false,
      canFailDelivery: false,
      canConfirmReturn: false,
      canCancel: false,
    };
  }

  const cancelled = status === "Cancelled";
  const paid = paymentStatus === "Paid";
  const beforeShipping = shippingStatus === "NotShipped" || shippingStatus === "Preparing";

  return {
    isTunisiaCod,
    canValidate: status === "Pending",
    canPrepare:
      isTunisiaCod &&
      (status === "Confirmed" || status === "Validated") &&
      shippingStatus === "NotShipped",
    canShip: isTunisiaCod
      ? status === "Preparing" && shippingStatus === "Preparing"
      : paid && !cancelled && beforeShipping,
    canDeliver:
      isTunisiaCod && status === "Shipped" && shippingStatus === "Shipped",
    canMarkPaid: isTunisiaCod
      ? status === "Delivered" && shippingStatus === "Delivered" && paymentStatus === "Unpaid"
      : !paid && !cancelled,
    canFailDelivery:
      isTunisiaCod && status === "Shipped" && shippingStatus === "Shipped" && !paid,
    canConfirmReturn:
      isTunisiaCod && status === "DeliveryFailed" && shippingStatus === "DeliveryFailed",
    canCancel: !paid && !cancelled && beforeShipping,
  };
}

export function getInvoiceSettlementLabel(paymentStatus?: string | null) {
  return paymentStatus === "Paid" ? "FACTURE ACQUITTÉE" : "FACTURE NON ACQUITTÉE";
}

export function getPaidRevenueByCurrency(stats: {
  paidRevenue: number;
  paidRevenueByCurrency?: { EUR?: number; TND?: number } | null;
}) {
  if (!stats.paidRevenueByCurrency) return null;
  return {
    EUR: stats.paidRevenueByCurrency.EUR ?? stats.paidRevenue,
    TND: stats.paidRevenueByCurrency.TND ?? 0,
  };
}
