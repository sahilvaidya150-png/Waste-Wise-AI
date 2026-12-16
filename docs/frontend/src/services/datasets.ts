import { requestJson } from "./api";

export type DatasetInfo = {
  name: string;
  description: string;
  file: string;
};

export type DatasetName = "products" | "inventory";

export type DatasetCatalog = {
  datasets: DatasetInfo[];
};

export type DatasetPage = {
  dataset: DatasetName;
  columns: string[];
  total: number;
  page: number;
  page_size: number;
  items: Record<string, unknown>[];
};

export function listDatasets(signal?: AbortSignal): Promise<DatasetCatalog> {
  return requestJson<DatasetCatalog>("/api/v1/datasets", { signal });
}

export function getDatasetPage(
  dataset: DatasetName,
  page: number,
  pageSize: number,
  search: string,
  signal?: AbortSignal,
): Promise<DatasetPage> {
  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (search.trim()) query.set("search", search.trim());
  return requestJson<DatasetPage>(
    `/api/v1/datasets/${dataset}?${query.toString()}`,
    { signal },
  );
}
