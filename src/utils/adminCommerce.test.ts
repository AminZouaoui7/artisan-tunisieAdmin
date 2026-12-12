import assert from "node:assert/strict";
import test from "node:test";
import {
  formatAdminMoney,
  getInvoiceSettlementLabel,
  getOrderCapabilities,
  getOrderMarketLabel,
  getPaidRevenueByCurrency,
  hasTunisiaPriceContract,
  parseTunisiaPriceInput,
} from "./adminCommerce.ts";

test("prixT accepte trois décimales et la virgule française", () => {
  assert.deepEqual(parseTunisiaPriceInput("250,500"), { kind: "valid", value: 250.5 });
  assert.deepEqual(parseTunisiaPriceInput("250.125"), { kind: "valid", value: 250.125 });
});

test("prixT vide produit une suppression explicite sans zéro", () => {
  assert.deepEqual(parseTunisiaPriceInput("  "), { kind: "empty", value: null });
});

test("prixT refuse zéro, négatif et plus de trois décimales", () => {
  assert.equal(parseTunisiaPriceInput("0").kind, "invalid");
  assert.equal(parseTunisiaPriceInput("-1").kind, "invalid");
  assert.equal(parseTunisiaPriceInput("10,1234").kind, "invalid");
});

test("le contrat produit distingue prixT absent, null et positif", () => {
  assert.equal(hasTunisiaPriceContract({ price: 100 }), false);
  assert.equal(hasTunisiaPriceContract({ price: 100, prixT: null }), true);
  assert.equal(hasTunisiaPriceContract({ price: 100, prixT: 300 }), true);
});

test("les montants EUR et TND gardent leur précision", () => {
  assert.match(formatAdminMoney(150, "EUR"), /150,00/);
  assert.equal(formatAdminMoney(250.5, "TND"), "250,500 DT");
});

test("le parcours tunisien COD autorise expédition sans paiement", () => {
  const capabilities = getOrderCapabilities({
    market: "Tunisia",
    deliveryType: "DomesticDelivery",
    paymentMethod: "CashOnDelivery",
    status: "Preparing",
    paymentStatus: "Unpaid",
    shippingStatus: "Preparing",
  });
  assert.equal(capabilities.canShip, true);
  assert.equal(capabilities.canMarkPaid, false);
});

test("l'encaissement COD est refusé avant livraison et autorisé après", () => {
  const base = {
    market: "Tunisia",
    deliveryType: "DomesticDelivery",
    paymentMethod: "CashOnDelivery",
    paymentStatus: "Unpaid",
  };
  assert.equal(getOrderCapabilities({ ...base, status: "Shipped", shippingStatus: "Shipped" }).canMarkPaid, false);
  assert.equal(getOrderCapabilities({ ...base, status: "Delivered", shippingStatus: "Delivered" }).canMarkPaid, true);
});

test("échec puis retour physique suivent le parcours COD", () => {
  const base = {
    market: "Tunisia",
    deliveryType: "DomesticDelivery",
    paymentMethod: "CashOnDelivery",
    paymentStatus: "Unpaid",
  };
  assert.equal(getOrderCapabilities({ ...base, status: "Shipped", shippingStatus: "Shipped" }).canFailDelivery, true);
  assert.equal(getOrderCapabilities({ ...base, status: "DeliveryFailed", shippingStatus: "DeliveryFailed" }).canConfirmReturn, true);
});

test("l'annulation est limitée aux commandes non payées avant expédition", () => {
  assert.equal(getOrderCapabilities({ status: "Confirmed", paymentStatus: "Unpaid", shippingStatus: "NotShipped" }).canCancel, true);
  assert.equal(getOrderCapabilities({ status: "Confirmed", paymentStatus: "Paid", shippingStatus: "NotShipped" }).canCancel, false);
  assert.equal(getOrderCapabilities({ status: "Shipped", paymentStatus: "Unpaid", shippingStatus: "Shipped" }).canCancel, false);
});

test("le parcours international historique exige le paiement avant expédition", () => {
  const unpaid = getOrderCapabilities({
    status: "Confirmed",
    paymentStatus: "Unpaid",
    shippingStatus: "NotShipped",
  });
  const paid = getOrderCapabilities({
    status: "Confirmed",
    paymentStatus: "Paid",
    shippingStatus: "NotShipped",
  });
  assert.equal(unpaid.canShip, false);
  assert.equal(paid.canShip, true);
  assert.equal(getOrderMarketLabel({}), "International (historique)");
});

test("un statut inconnu neutralise toutes les actions", () => {
  const capabilities = getOrderCapabilities({
    status: "FutureStatus",
    paymentStatus: "Unpaid",
    shippingStatus: "NotShipped",
  });
  assert.equal(Object.values(capabilities).some(Boolean), false);
});

test("une facture non payée n'est jamais marquée acquittée", () => {
  assert.equal(getInvoiceSettlementLabel("Unpaid"), "FACTURE NON ACQUITTÉE");
  assert.equal(getInvoiceSettlementLabel("Paid"), "FACTURE ACQUITTÉE");
});

test("les revenus EUR et TND restent séparés sans conversion", () => {
  assert.deepEqual(
    getPaidRevenueByCurrency({
      paidRevenue: 100,
      paidRevenueByCurrency: { EUR: 100, TND: 300 },
    }),
    { EUR: 100, TND: 300 }
  );
});

test("le dashboard historique conserve paidRevenue quand le détail est absent", () => {
  assert.equal(getPaidRevenueByCurrency({ paidRevenue: 100 }), null);
});
