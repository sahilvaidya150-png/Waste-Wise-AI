import { useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Database,
  LoaderCircle,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  getDatasetPage,
  listDatasets,
  type DatasetInfo,
  type DatasetName,
  type DatasetPage,
} from "../services/datasets";

const PAGE_SIZES: Record<DatasetName, number> = {
  products: 10,
  inventory: 25,
};

function isDatasetName(value: string): value is DatasetName {
  return value === "products" || value === "inventory";
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function Datasets() {
  const [datasets, setDatasets] = useState<DatasetInfo[] | null>(null);
  const [dataset, setDataset] = useState<DatasetName>("products");
  const [data, setData] = useState<DatasetPage | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [dataRetry, setDataRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogError(null);

    void listDatasets(controller.signal)
      .then((result) => {
        const available = result.datasets.filter(
          (item): item is DatasetInfo & { name: DatasetName } =>
            isDatasetName(item.name),
        );
        setDatasets(available);
        setDataset((current) =>
          available.some(({ name }) => name === current)
            ? current
            : available[0]?.name ?? "products",
        );
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setDatasets([]);
        setCatalogError(
          error instanceof Error
            ? error.message
            : "The dataset list could not be loaded.",
        );
      });

    return () => controller.abort();
  }, [catalogRetry]);

  useEffect(() => {
    if (!datasets?.some(({ name }) => name === dataset)) return;

    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    const delay = search.trim() ? 300 : 0;
    const timeout = window.setTimeout(() => {
      void getDatasetPage(
        dataset,
        page,
        PAGE_SIZES[dataset],
        search,
        controller.signal,
      )
        .then((result) => setData(result))
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === "AbortError") return;
          setData(null);
          setLoadError(
            error instanceof Error
              ? error.message
              : "Dataset records could not be loaded.",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, delay);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [datasets, dataset, page, search, dataRetry]);

  const columns = data?.columns ?? [];
  const pageSize = data?.page_size ?? PAGE_SIZES[dataset];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));
  const datasetLabel = dataset === "products" ? "Products CSV" : "Inventory CSV";

  function changeDataset(value: string) {
    if (!isDatasetName(value)) return;
    setDataset(value);
    setPage(1);
    setSearch("");
    setData(null);
  }

  return (
    <section className="data-page dataset-page" aria-labelledby="datasets-title">
      <header className="data-page-heading dataset-heading">
        <div>
          <p className="eyebrow">DATA MANAGEMENT</p>
          <h1 id="datasets-title">CSV Datasets</h1>
          <p>
            Explore the machine-learning CSV datasets without changing
            operational MySQL records.
          </p>
        </div>
        <Database aria-hidden="true" size={32} />
      </header>

      <section className="data-form dataset-controls" aria-label="Dataset controls">
        <label className="field dataset-select">
          <span>Select dataset</span>
          <select
            aria-label="Select dataset"
            disabled={!datasets?.length}
            value={dataset}
            onChange={(event) => changeDataset(event.target.value)}
          >
            {(datasets ?? []).map((item) => (
              <option key={item.name} value={item.name}>
                {item.name === "products"
                  ? "Products CSV"
                  : item.name === "inventory"
                    ? "Inventory CSV"
                    : item.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field dataset-search">
          <span>Search text fields</span>
          <span className="dataset-search-input">
            <Search aria-hidden="true" size={17} />
            <input
              aria-label="Search dataset text fields"
              type="search"
              placeholder="Search category or product text..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </span>
        </label>

        <button
          className="button button-outline dataset-reset"
          type="button"
          onClick={() => {
            setPage(1);
            setSearch("");
            setDataRetry((retry) => retry + 1);
          }}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </section>

      {(catalogError || loadError) && (
        <div className="inline-alert dataset-error" role="alert">
          <AlertCircle size={19} />
          <div>
            <strong>Datasets could not be loaded</strong>
            <p>{catalogError ?? loadError}</p>
            <button
              className="text-button"
              type="button"
              onClick={() => {
                if (catalogError) setCatalogRetry((retry) => retry + 1);
                else setDataRetry((retry) => retry + 1);
              }}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {datasets?.length === 0 && !catalogError && (
        <div className="result-empty">
          <h2>No CSV datasets are available</h2>
          <p>The backend did not report any supported datasets.</p>
        </div>
      )}

      <section className="dataset-summary" aria-label="Dataset summary">
        <article className="dataset-summary-card">
          <span>Dataset</span>
          <strong>{datasets === null ? "Loading" : datasetLabel}</strong>
          <small>{datasets?.find(({ name }) => name === dataset)?.file ?? "CSV file"}</small>
        </article>
        <article className="dataset-summary-card">
          <span>Total records{search.trim() ? " matching search" : ""}</span>
          <strong>{data?.total.toLocaleString() ?? "—"}</strong>
          <small>{loading ? "Updating results" : "From the selected CSV"}</small>
        </article>
        <article className="dataset-summary-card">
          <span>Columns</span>
          <strong>{data ? columns.length : "—"}</strong>
          <small>Fields in this dataset</small>
        </article>
        <article className="dataset-summary-card">
          <span>Current page</span>
          <strong>{data ? `${data.page} / ${totalPages}` : "—"}</strong>
          <small>{pageSize} rows per page</small>
        </article>
      </section>

      <section className="data-table-panel dataset-table-panel">
        <div className="data-section-heading dataset-table-heading">
          <div>
            <h2>Dataset records</h2>
            <p>
              {data
                ? `Showing ${data.items.length.toLocaleString()} of ${data.total.toLocaleString()} matching records.`
                : `Browse ${datasetLabel.toLowerCase()} a page at a time.`}
            </p>
          </div>
          {loading && (
            <span className="dataset-loading" role="status" aria-live="polite">
              <LoaderCircle className="spin" size={16} />
              Loading records
            </span>
          )}
        </div>

        <div className="data-table-scroll dataset-table-scroll">
          <table className="data-table dataset-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col">{column.replace(/_/g, " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)}>
                    <div className="data-state">
                      <LoaderCircle className="spin" size={18} />
                      Loading CSV records…
                    </div>
                  </td>
                </tr>
              )}
              {!loading && !loadError && data?.items.length === 0 && (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)}>
                    <div className="data-state">No records match this search.</div>
                  </td>
                </tr>
              )}
              {data?.items.map((row, index) => (
                <tr
                  key={String(
                    row.batch_id ?? row.product_id ?? `${data.page}-${index}`,
                  )}
                >
                  {columns.map((column) => (
                    <td key={column}>{displayValue(row[column])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="pagination dataset-pagination">
          <span>
            {data
              ? `Page ${data.page} of ${totalPages}`
              : datasets === null
                ? "Loading dataset list"
                : "Waiting for records"}
          </span>
          <div>
            <button
              className="button button-outline"
              type="button"
              disabled={!data || data.page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft size={16} />
              Previous
            </button>
            <button
              className="button button-outline"
              type="button"
              disabled={!data || data.page >= totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      </section>
    </section>
  );
}
