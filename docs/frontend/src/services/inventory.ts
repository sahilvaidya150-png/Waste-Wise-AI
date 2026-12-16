import { requestJson } from "./api";

export type InventoryBatch = {
  batch_id: number;
  product_id: number;
  received_at: string;
  expiry_date: string;
  initial_quantity: string;
  quantity_remaining: string;
  created_at: string;
  updated_at: string;
};

export type InventoryBatchPage = {
  items: InventoryBatch[];
  total: number;
  limit: number;
  offset: number;
};

export type InventoryBatchCreate = {
  product_id: number;
  received_at: string;
  expiry_date: string;
  initial_quantity: string;
  quantity_remaining: string;
};

export type InventoryBatchUpdate = {
  received_at?: string;
  expiry_date?: string;
};

export type InventoryTransaction = {
  transaction_id: number;
  product_id: number;
  batch_id: number | null;
  transaction_type: "receipt" | "sale" | "adjustment" | "waste";
  quantity_delta: string;
  transaction_at: string;
  reason: string | null;
  notes: string | null;
};

export type InventoryTransactionPage = {
  items: InventoryTransaction[];
  total: number;
  limit: number;
  offset: number;
};

export type StockPostingRequest =
  | {
      transaction_type: "receipt";
      product_id: number;
      received_at: string;
      expiry_date: string;
      quantity_delta: string;
      reason?: string;
      notes?: string;
    }
  | {
      transaction_type: "sale" | "adjustment" | "waste";
      product_id: number;
      batch_id: number;
      quantity_delta: string;
      reason?: string;
      notes?: string;
    };

export type WasteRecord = {
  waste_record_id: number;
  product_id: number;
  batch_id: number | null;
  quantity: string;
  recorded_at: string;
  reason: string | null;
  inventory_transaction_id: number | null;
};

export type StockPostingResponse = {
  transaction: InventoryTransaction;
  batch: InventoryBatch;
  quantity_before: string | null;
  quantity_after: string;
  waste_record: WasteRecord | null;
};

export type BatchFilters = {
  product_id?: number;
  expiry_from?: string;
  expiry_to?: string;
};

export type TransactionFilters = {
  product_id?: number;
  batch_id?: number;
  transaction_type?: InventoryTransaction["transaction_type"];
};

function queryString(
  filters: Record<string, string | number | undefined>,
  limit: number,
  offset: number,
): string {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return query.toString();
}

export function listBatches(
  filters: BatchFilters = {},
  limit = 50,
  offset = 0,
): Promise<InventoryBatchPage> {
  return requestJson<InventoryBatchPage>(
    `/api/v1/inventory/batches?${queryString(filters, limit, offset)}`,
  );
}

export function createBatch(batch: InventoryBatchCreate): Promise<InventoryBatch> {
  return requestJson<InventoryBatch>("/api/v1/inventory/batches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(batch),
  });
}

export function updateBatch(
  batchId: number,
  changes: InventoryBatchUpdate,
): Promise<InventoryBatch> {
  return requestJson<InventoryBatch>(`/api/v1/inventory/batches/${batchId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
}

export function listTransactions(
  filters: TransactionFilters = {},
  limit = 50,
  offset = 0,
  signal?: AbortSignal,
): Promise<InventoryTransactionPage> {
  return requestJson<InventoryTransactionPage>(
    `/api/v1/inventory/transactions?${queryString(filters, limit, offset)}`,
    { signal },
  );
}

export function createStockPosting(
  posting: StockPostingRequest,
  idempotencyKey: string,
): Promise<StockPostingResponse> {
  return requestJson<StockPostingResponse>("/api/v1/inventory/postings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(posting),
  });
}
