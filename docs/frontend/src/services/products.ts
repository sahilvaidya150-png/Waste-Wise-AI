import { requestJson } from "./api";

// Supported IDs are read from the current saved demand model artifact.
export const SUPPORTED_DEMAND_PRODUCT_IDS = [
  1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010,
] as const;

export type Product = {
  product_id: number;
  product_name: string;
  category: string;
  shelf_life_days: number;
  selling_price: string;
  unit_cost: string;
  created_at: string;
  updated_at: string;
};

export type ProductPage = {
  items: Product[];
  total: number;
  limit: number;
  offset: number;
};

export type ProductCreate = {
  product_id: number;
  product_name: string;
  category: string;
  shelf_life_days: number;
  selling_price: string;
  unit_cost: string;
};

export type ProductUpdate = Partial<Omit<ProductCreate, "product_id">>;

export function listProducts(limit = 50, offset = 0, search?: string): Promise<ProductPage> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (search?.trim()) query.set("search", search.trim());
  return requestJson<ProductPage>(`/api/v1/products?${query}`);
}

export function createProduct(product: ProductCreate): Promise<Product> {
  return requestJson<Product>("/api/v1/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(product),
  });
}

export function updateProduct(
  productId: number,
  changes: ProductUpdate,
): Promise<Product> {
  return requestJson<Product>(`/api/v1/products/${productId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
}

export function deleteProduct(productId: number): Promise<void> {
  return requestJson<void>(`/api/v1/products/${productId}`, {
    method: "DELETE",
  });
}