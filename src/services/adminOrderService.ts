import { adminFetch } from "./adminApi.ts";
import type { AdminRequest } from "./adminProductService.ts";

export type AdminOrderListItem = {
  id: string;
  publicReference?: string;
  customerName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  totalAmount: number;
  currency?: string | null;
  market?: string | null;
  deliveryType?: string | null;
  shippingAmount?: number | null;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  shippingStatus: string;
  trackingNumber?: string | null;
  shippingProvider?: string | null;
  invoiceNumber?: string | null;
  createdAt: string;
  itemsCount: number;
};

export type AdminOrderItem = {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  product?: { id: number; name: string; mainImageUrl?: string };
};

export type AdminOrderDetails = Omit<AdminOrderListItem, "customerName" | "itemsCount"> & {
  firstName: string;
  lastName: string;
  addressLine1: string;
  addressLine2?: string;
  postalCode: string;
  updatedAt?: string;
  paidAt?: string;
  invoiceSentAt?: string;
  deliveryFailureReason?: string | null;
  returnedAt?: string | null;
  items: AdminOrderItem[];
};

export type AdminOrderFilters = {
  search?: string;
  status?: string;
  paymentStatus?: string;
  shippingStatus?: string;
};

export function buildAdminOrdersPath(filters: AdminOrderFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.paymentStatus) params.set("paymentStatus", filters.paymentStatus);
  if (filters.shippingStatus) params.set("shippingStatus", filters.shippingStatus);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  const query = params.toString();
  return `/admin/orders${query ? `?${query}` : ""}`;
}

export function getAdminOrders(
  filters: AdminOrderFilters,
  request: AdminRequest = adminFetch
) {
  return request<AdminOrderListItem[]>(buildAdminOrdersPath(filters));
}

export function getAdminOrderById(id: string, request: AdminRequest = adminFetch) {
  return request<AdminOrderDetails>(`/admin/orders/${id}`);
}

export function validateAdminOrder(id: string, request: AdminRequest = adminFetch) {
  return request(`/admin/orders/${id}/validate`, { method: "PATCH" });
}

export function markAdminOrderPaid(id: string, request: AdminRequest = adminFetch) {
  return request(`/admin/orders/${id}/mark-paid`, { method: "PATCH" });
}

export function cancelAdminOrder(id: string, request: AdminRequest = adminFetch) {
  return request(`/admin/orders/${id}/cancel`, { method: "PATCH" });
}

export function updateAdminOrderStatus(
  id: string,
  data: { status: string; shippingProvider?: string | null; trackingNumber?: string | null },
  request: AdminRequest = adminFetch
) {
  return request(`/admin/orders/${id}/status`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function shipAdminOrder(
  id: string,
  data: { status: "Shipped"; shippingProvider?: string | null; trackingNumber?: string | null },
  request: AdminRequest = adminFetch
) {
  return request(`/admin/orders/${id}/shipping`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function markAdminDeliveryFailed(
  id: string,
  reason: string,
  request: AdminRequest = adminFetch
) {
  return request(`/admin/orders/${id}/delivery-failed`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

export function confirmAdminReturn(id: string, request: AdminRequest = adminFetch) {
  return request(`/admin/orders/${id}/confirm-return`, { method: "PATCH" });
}
