import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAdminProductsPath,
  getAdminProductById,
  updateAdminTunisiaPrice,
  type AdminRequest,
} from "./adminProductService.ts";
import {
  buildAdminOrdersPath,
  cancelAdminOrder,
  confirmAdminReturn,
  markAdminDeliveryFailed,
  markAdminOrderPaid,
  shipAdminOrder,
  updateAdminOrderStatus,
  validateAdminOrder,
} from "./adminOrderService.ts";

test("le filtre prixT est envoyé côté serveur avec la pagination", () => {
  const path = buildAdminProductsPath({ page: 3, pageSize: 12, prixTMissing: true, search: "kilim" });
  assert.match(path, /page=3/);
  assert.match(path, /pageSize=12/);
  assert.match(path, /prixTMissing=true/);
  assert.match(path, /search=kilim/);
});

test("le détail complet est chargé avant modification", async () => {
  let receivedPath = "";
  const request: AdminRequest = async <T>(path: string) => {
    receivedPath = path;
    return { id: 42, images: [{ id: 1 }] } as T;
  };
  const result = await getAdminProductById(42, request);
  assert.equal(receivedPath, "/admin/products/42");
  assert.equal(result.images.length, 1);
});

test("la modification rapide envoie uniquement prixT, y compris null", async () => {
  const calls: Array<{ path: string; options?: RequestInit }> = [];
  const request: AdminRequest = async <T>(path: string, options?: RequestInit) => {
    calls.push({ path, options });
    return { id: 7, prixT: null } as T;
  };
  await updateAdminTunisiaPrice(7, null, request);
  assert.equal(calls[0].path, "/admin/products/7/tunisia-price");
  assert.equal(calls[0].options?.method, "PATCH");
  assert.deepEqual(JSON.parse(String(calls[0].options?.body)), { prixT: null });
});

test("la modification rapide préserve prix international, images, statut et variantes", async () => {
  const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
  const request: AdminRequest = async <T>(path: string, options?: RequestInit) => {
    calls.push({ path, body: JSON.parse(String(options?.body)) });
    return { id: 8, prixT: 250.5 } as T;
  };
  await updateAdminTunisiaPrice(7, 250.5, request);
  await updateAdminTunisiaPrice(8, 300, request);
  assert.deepEqual(calls[0].body, { prixT: 250.5 });
  assert.deepEqual(Object.keys(calls[0].body), ["prixT"]);
  assert.notEqual(calls[0].path, calls[1].path);
});

test("une erreur réseau de modification rapide est propagée", async () => {
  const request: AdminRequest = async () => {
    throw new Error("réseau indisponible");
  };
  await assert.rejects(() => updateAdminTunisiaPrice(1, 250, request), /réseau indisponible/);
});

test("aucun paramètre market inventé pour la liste des commandes", () => {
  const path = buildAdminOrdersPath({ search: "CMD", status: "Pending" });
  assert.match(path, /search=CMD/);
  assert.match(path, /status=Pending/);
  assert.doesNotMatch(path, /market=/);
});

test("l'expédition COD accepte les informations facultatives", async () => {
  let body = "";
  const request: AdminRequest = async <T>(_path: string, options?: RequestInit) => {
    body = String(options?.body);
    return {} as T;
  };
  await shipAdminOrder(
    "order-1",
    { status: "Shipped", shippingProvider: "DomesticDelivery", trackingNumber: null },
    request
  );
  assert.deepEqual(JSON.parse(body), {
    status: "Shipped",
    shippingProvider: "DomesticDelivery",
    trackingNumber: null,
  });
});

test("préparation, livraison et échec utilisent les contrats exacts", async () => {
  const calls: Array<{ path: string; method?: string; body?: string }> = [];
  const request: AdminRequest = async <T>(path: string, options?: RequestInit) => {
    calls.push({ path, method: options?.method, body: String(options?.body || "") });
    return {} as T;
  };
  await updateAdminOrderStatus("o", { status: "Preparing" }, request);
  await updateAdminOrderStatus(
    "o",
    { status: "Delivered", shippingProvider: "DomesticDelivery", trackingNumber: null },
    request
  );
  await markAdminDeliveryFailed("o", "Client absent", request);
  assert.deepEqual(calls.map((call) => [call.path, call.method]), [
    ["/admin/orders/o/status", "PUT"],
    ["/admin/orders/o/status", "PUT"],
    ["/admin/orders/o/delivery-failed", "PATCH"],
  ]);
  assert.deepEqual(JSON.parse(calls[2].body || "{}"), { reason: "Client absent" });
});

test("validation, encaissement, annulation et retour utilisent des PATCH sans payload inventé", async () => {
  const calls: Array<{ path: string; options?: RequestInit }> = [];
  const request: AdminRequest = async <T>(path: string, options?: RequestInit) => {
    calls.push({ path, options });
    return {} as T;
  };
  await validateAdminOrder("o", request);
  await markAdminOrderPaid("o", request);
  await cancelAdminOrder("o", request);
  await confirmAdminReturn("o", request);
  assert.deepEqual(calls.map(({ path, options }) => [path, options?.method, options?.body]), [
    ["/admin/orders/o/validate", "PATCH", undefined],
    ["/admin/orders/o/mark-paid", "PATCH", undefined],
    ["/admin/orders/o/cancel", "PATCH", undefined],
    ["/admin/orders/o/confirm-return", "PATCH", undefined],
  ]);
});
