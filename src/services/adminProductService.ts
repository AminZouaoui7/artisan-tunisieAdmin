import { adminFetch } from "./adminApi.ts";

export type AdminRequest = <T>(path: string, options?: RequestInit) => Promise<T>;

export type AdminProductImage = {
  id: number;
  productId: number;
  imageUrl: string;
  sortOrder: number;
  isMain: boolean;
};

export type AdminProductDto = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  category?: string;
  type?: string;
  technique?: string;
  region?: string;
  material?: string;
  colors?: string;
  lengthCm?: number;
  widthCm?: number;
  dimensions?: string;
  weightKg?: number;
  ageYears?: number;
  condition?: string;
  density?: string;
  shape?: string;
  style?: string;
  isHandmade?: boolean;
  isUniquePiece?: boolean;
  usageSpace?: string;
  careInstructions?: string;
  shortStory?: string;
  price: number;
  prixT?: number | null;
  stock: number;
  isActive: boolean;
  isFeatured: boolean;
  isAvailable: boolean;
  status: string;
  isPriceOnRequestOnlyInTunisia: boolean;
  mainImageUrl?: string | null;
  images: AdminProductImage[];
  createdAt: string;
  variantGroupKey?: string | null;
};

export type AdminProductsResponse = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  missingPrixTCount?: number;
  items: AdminProductDto[];
};

export type AdminProductsQuery = {
  page: number;
  pageSize?: number;
  search?: string;
  status?: string;
  active?: string;
  featured?: string;
  prixTMissing?: boolean;
};

export function buildAdminProductsPath(query: AdminProductsQuery) {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize ?? 12),
    sortBy: "createdAt",
    sortDirection: "desc",
  });

  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.status) params.set("status", query.status);
  if (query.active) params.set("active", query.active);
  if (query.featured) params.set("featured", query.featured);
  if (typeof query.prixTMissing === "boolean") {
    params.set("prixTMissing", String(query.prixTMissing));
  }

  return `/admin/products?${params.toString()}`;
}

export function getAdminProducts(
  query: AdminProductsQuery,
  request: AdminRequest = adminFetch
) {
  return request<AdminProductsResponse>(buildAdminProductsPath(query));
}

export function getAdminProductById(
  id: number,
  request: AdminRequest = adminFetch
) {
  return request<AdminProductDto>(`/admin/products/${id}`);
}

export function updateAdminTunisiaPrice(
  id: number,
  prixT: number | null,
  request: AdminRequest = adminFetch
) {
  return request<{ id: number; prixT: number | null }>(
    `/admin/products/${id}/tunisia-price`,
    {
      method: "PATCH",
      body: JSON.stringify({ prixT }),
    }
  );
}
