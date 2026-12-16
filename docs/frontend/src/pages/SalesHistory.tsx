import { useCallback, useEffect, useState } from "react";
import { AlertCircle, LoaderCircle, RefreshCw, TrendingUp } from "lucide-react";
import { listProducts, type Product } from "../services/products";
import {
  listTransactions,
  type InventoryTransaction,
} from "../services/inventory";

const PAGE_SIZE = 20;

export default function SalesHistory() {
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [products, setProducts] = useState<Map<number, Product>>(new Map());
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (nextOffset = 0) => {
    setLoading(true);
    setError(null);
    const [salesResult, productsResult] = await Promise.allSettled([
      listTransactions({ transaction_type: "sale" }, PAGE_SIZE, nextOffset),
      listProducts(100, 0),
    ]);

    if (salesResult.status === "rejected") {
      setTransactions([]);
      setTotal(0);
      setError(
        salesResult.reason instanceof Error
          ? salesResult.reason.message
          : "Sales history could not be loaded.",
      );
    } else {
      setTransactions(salesResult.value.items);
      setTotal(salesResult.value.total);
      setOffset(salesResult.value.offset);
    }

    if (productsResult.status === "fulfilled") {
      setProducts(new Map(productsResult.value.items.map((item) => [item.product_id, item])));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const pageQuantity = transactions.reduce(
    (sum, transaction) => sum + Math.abs(Number(transaction.quantity_delta)),
    0,
  );

  return (
    <section className="workspace-page" aria-labelledby="sales-title">
      <header className="workspace-heading">
        <p className="eyebrow">OPERATIONAL TRANSACTIONS</p>
        <div className="workspace-title-row">
          <div>
            <h1 id="sales-title">Sales history</h1>
            <p className="workspace-intro">
              Sale transactions recorded in the operational inventory ledger.
            </p>
          </div>
          <button className="button button-outline" onClick={() => void refresh(offset)} disabled={loading}>
            <RefreshCw size={16} className={loading ? "spin" : undefined} />
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </header>

      <div className="workspace-summary">
        <article className="workspace-summary-card">
          <span className="workspace-icon icon-green"><TrendingUp size={19} /></span>
          <div><span>Recorded sale transactions</span><strong>{loading ? "…" : total.toLocaleString()}</strong></div>
        </article>
        <article className="workspace-summary-card">
          <span className="workspace-icon icon-blue"><TrendingUp size={19} /></span>
          <div><span>Units on this page</span><strong>{loading ? "…" : pageQuantity.toLocaleString(undefined, { maximumFractionDigits: 3 })}</strong></div>
        </article>
      </div>

      <section className="workspace-panel data-table-panel" aria-label="Sales transaction list">
        {error && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load sales history.</strong><p>{error}</p><button className="text-button" onClick={() => void refresh(offset)}>Retry</button></div></div>}
        {loading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading sales…</p> :
          !error && transactions.length === 0 ? <p className="data-state">No sale transactions have been recorded.</p> :
            transactions.length > 0 && <>
              <div className="data-table-scroll"><table className="data-table">
                <thead><tr><th scope="col">Date</th><th scope="col">Product</th><th scope="col">Batch</th><th scope="col">Quantity sold</th><th scope="col">Reason / notes</th></tr></thead>
                <tbody>{transactions.map((transaction) => (
                  <tr key={transaction.transaction_id}>
                    <td>{new Date(transaction.transaction_at).toLocaleString()}</td>
                    <td>{products.get(transaction.product_id)?.product_name ?? `Product ${transaction.product_id}`}</td>
                    <td>{transaction.batch_id ?? "—"}</td>
                    <td>{Math.abs(Number(transaction.quantity_delta)).toLocaleString(undefined, { maximumFractionDigits: 3 })}</td>
                    <td>{transaction.reason ?? transaction.notes ?? "—"}</td>
                  </tr>
                ))}</tbody>
              </table></div>
              <div className="pagination">
                <span>Showing {offset + 1}–{Math.min(offset + transactions.length, total)} of {total}</span>
                <div>
                  <button className="button button-outline" disabled={offset === 0 || loading} onClick={() => void refresh(Math.max(0, offset - PAGE_SIZE))}>Previous</button>
                  <button className="button button-outline" disabled={offset + PAGE_SIZE >= total || loading} onClick={() => void refresh(offset + PAGE_SIZE)}>Next</button>
                </div>
              </div>
            </>}
        <p className="data-note">This view reports inventory ledger sales; the project does not have a separate revenue or point-of-sale data source.</p>
      </section>
    </section>
  );
}