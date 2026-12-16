import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { ApiError } from "../services/api";
import {
  createStockPosting,
  listBatches,
  listTransactions,
  updateBatch,
  type InventoryBatch,
  type InventoryTransaction,
  type StockPostingRequest,
} from "../services/inventory";

const PAGE_SIZE = 20;

type BatchForm = {
  product_id: string;
  received_at: string;
  expiry_date: string;
  quantity: string;
};

const emptyForm: BatchForm = {
  product_id: "",
  received_at: "",
  expiry_date: "",
  quantity: "",
};

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function expiryStatus(value: string): { label: string; tone: string } | null {
  const today = new Date().toISOString().slice(0, 10);
  const days = Math.round(
    (Date.parse(`${value}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
  if (days < 0) return { label: "Expired", tone: "expired" };
  if (days === 0) return { label: "Expires today", tone: "urgent" };
  if (days <= 7) return { label: `Expires in ${days} days`, tone: "soon" };
  return null;
}

export default function Inventory() {
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [batchTotal, setBatchTotal] = useState(0);
  const [transactionTotal, setTransactionTotal] = useState(0);
  const [batchOffset, setBatchOffset] = useState(0);
  const [transactionOffset, setTransactionOffset] = useState(0);
  const [batchLoading, setBatchLoading] = useState(true);
  const [transactionLoading, setTransactionLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [transactionError, setTransactionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [form, setForm] = useState<BatchForm>(emptyForm);
  const [postingType, setPostingType] = useState<"sale" | "adjustment" | "waste">("sale");
  const [postingForm, setPostingForm] = useState({
    product_id: "",
    batch_id: "",
    quantity: "",
    reason: "",
  });
  const [postingError, setPostingError] = useState<string | null>(null);
  const [postingSuccess, setPostingSuccess] = useState<string | null>(null);
  const [wasteConfirmed, setWasteConfirmed] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const retryKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const submissionLock = useRef(false);
  const [filterProduct, setFilterProduct] = useState("");
  const [filterExpiryFrom, setFilterExpiryFrom] = useState("");
  const [filterExpiryTo, setFilterExpiryTo] = useState("");
  const [transactionType, setTransactionType] = useState("");

  const loadBatches = useCallback(async (nextOffset = batchOffset) => {
    setBatchLoading(true);
    setBatchError(null);
    try {
      const page = await listBatches(
        {
          product_id: filterProduct ? Number(filterProduct) : undefined,
          expiry_from: filterExpiryFrom || undefined,
          expiry_to: filterExpiryTo || undefined,
        },
        PAGE_SIZE,
        nextOffset,
      );
      setBatches(page.items);
      setBatchTotal(page.total);
      setBatchOffset(page.offset);
    } catch (error) {
      setBatchError(error instanceof Error ? error.message : "Inventory batches could not be loaded.");
    } finally {
      setBatchLoading(false);
    }
  }, [batchOffset, filterExpiryFrom, filterExpiryTo, filterProduct]);

  const loadTransactions = useCallback(async (nextOffset = transactionOffset) => {
    setTransactionLoading(true);
    setTransactionError(null);
    try {
      const page = await listTransactions(
        { transaction_type: transactionType ? transactionType as InventoryTransaction["transaction_type"] : undefined },
        PAGE_SIZE,
        nextOffset,
      );
      setTransactions(page.items);
      setTransactionTotal(page.total);
      setTransactionOffset(page.offset);
    } catch (error) {
      setTransactionError(error instanceof Error ? error.message : "Transactions could not be loaded.");
    } finally {
      setTransactionLoading(false);
    }
  }, [transactionOffset, transactionType]);

  useEffect(() => {
    void loadBatches(0);
    void loadTransactions(0);
  }, []);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setFormError(null);
    setSuccessMessage(null);
  }

  function editBatch(batch: InventoryBatch) {
    setEditingId(batch.batch_id);
    setForm({
      product_id: String(batch.product_id),
      received_at: batch.received_at,
      expiry_date: batch.expiry_date,
      quantity: batch.initial_quantity,
    });
    setFormError(null);
    setSuccessMessage(null);
    const heading = document.getElementById("batch-form-title");
    if (heading && typeof heading.scrollIntoView === "function") {
      heading.scrollIntoView({ behavior: "smooth" });
    }
  }

  async function submitBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!validDate(form.received_at) || !validDate(form.expiry_date)) {
      setFormError("Received and expiry dates must be valid calendar dates.");
      return;
    }
    if (form.expiry_date < form.received_at) {
      setFormError("Expiry date must be on or after the received date.");
      return;
    }

    let request: StockPostingRequest | null = null;
    if (editingId === null) {
      const productId = Number(form.product_id);
      const decimalPattern = /^\d+(\.\d{1,3})?$/;
      if (!Number.isInteger(productId) || productId <= 0) {
        setFormError("Product ID must be a positive whole number.");
        return;
      }
      if (!decimalPattern.test(form.quantity) || !Number.isFinite(Number(form.quantity)) || Number(form.quantity) <= 0) {
        setFormError("Received quantity must be positive with up to 3 decimal places.");
        return;
      }
      request = {
        transaction_type: "receipt",
        product_id: productId,
        received_at: form.received_at,
        expiry_date: form.expiry_date,
        quantity_delta: form.quantity,
      };
    }

    if (submissionLock.current) return;
    submissionLock.current = true;
    setSaving(true);
    try {
      let savedMessage: string | null = null;
      if (editingId !== null) {
        await updateBatch(editingId, {
          received_at: form.received_at,
          expiry_date: form.expiry_date,
        });
        savedMessage = `Batch ${editingId} dates updated.`;
      } else if (request) {
        const fingerprint = JSON.stringify(request);
        const key = retryKey.current?.fingerprint === fingerprint
          ? retryKey.current.key
          : crypto.randomUUID();
        retryKey.current = { fingerprint, key };
        const result = await createStockPosting(request, key);
        retryKey.current = null;
        savedMessage = `Receipt recorded. Batch ${result.batch.batch_id} now has ${result.quantity_after} remaining.`;
      }
      resetForm();
      setSuccessMessage(savedMessage);
      await loadBatches(batchOffset);
      await loadTransactions(0);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Batch could not be saved.");
    } finally {
      setSaving(false);
      submissionLock.current = false;
    }
  }

  async function submitPosting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPostingError(null);
    setPostingSuccess(null);

    const productId = Number(postingForm.product_id);
    const batchId = Number(postingForm.batch_id);
    const decimalPattern = postingType === "adjustment"
      ? /^-?\d+(\.\d{1,3})?$/
      : /^\d+(\.\d{1,3})?$/;
    const amount = Number(postingForm.quantity);
    if (!Number.isInteger(productId) || productId <= 0) {
      setPostingError("Product ID must be a positive whole number.");
      return;
    }
    if (!Number.isInteger(batchId) || batchId <= 0) {
      setPostingError("Batch ID must be a positive whole number.");
      return;
    }
    if (!decimalPattern.test(postingForm.quantity) || !Number.isFinite(amount) || amount === 0) {
      setPostingError(
        postingType === "adjustment"
          ? "Adjustment must be a non-zero signed quantity with up to 3 decimal places."
          : "Quantity must be positive with up to 3 decimal places.",
      );
      return;
    }
    if (postingType === "waste" && !postingForm.reason.trim()) {
      setPostingError("A reason is required for confirmed operational waste.");
      return;
    }
    if (postingType === "waste" && !wasteConfirmed) {
      setPostingError("Confirm that this is actual operational waste before posting.");
      return;
    }

    const delta = postingType === "adjustment"
      ? postingForm.quantity
      : `-${postingForm.quantity}`;
    const posting: StockPostingRequest = {
      transaction_type: postingType,
      product_id: productId,
      batch_id: batchId,
      quantity_delta: delta,
      reason: postingForm.reason.trim() || undefined,
    };
    if (submissionLock.current) return;
    const fingerprint = JSON.stringify(posting);
    const key = retryKey.current?.fingerprint === fingerprint
      ? retryKey.current.key
      : crypto.randomUUID();
    retryKey.current = { fingerprint, key };

    submissionLock.current = true;
    setSaving(true);
    try {
      const result = await createStockPosting(posting, key);
      retryKey.current = null;
      setPostingSuccess(
        `${postingType === "waste" ? "Confirmed waste" : postingType} posted. Batch ${result.batch.batch_id}: ${result.quantity_before} -> ${result.quantity_after}.`,
      );
      setPostingForm((current) => ({ ...current, quantity: "", reason: "" }));
      setWasteConfirmed(false);
      await loadBatches(0);
      await loadTransactions(0);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Stock posting failed.";
      setPostingError(
        error instanceof ApiError && error.status === 409
          ? `${message} Refresh inventory and verify the batch balance before retrying.`
          : `${message} Your values are preserved; retry with the same values to safely reuse the request key.`,
      );
    } finally {
      setSaving(false);
      submissionLock.current = false;
    }
  }

  function applyBatchFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filterProduct && (!Number.isInteger(Number(filterProduct)) || Number(filterProduct) <= 0)) {
      setBatchError("Product ID filter must be a positive whole number.");
      return;
    }
    void loadBatches(0);
  }

  return (
    <section className="data-page" aria-labelledby="inventory-title">
      <header className="data-page-heading">
        <div>
          <p className="eyebrow">DATABASE INVENTORY</p>
          <h1 id="inventory-title">Inventory</h1>
          <p>Receipts and stock postings update batch quantities atomically. Legacy transaction entries remain ledger-only.</p>
        </div>
        <button className="button button-outline" onClick={() => { void loadBatches(batchOffset); void loadTransactions(transactionOffset); }} disabled={batchLoading || transactionLoading}>
          <RefreshCw size={16} className={batchLoading || transactionLoading ? "spin" : undefined} />
          {batchLoading || transactionLoading ? "Loading…" : "Refresh"}
        </button>
      </header>

      <form className="data-form" onSubmit={(event) => void submitBatch(event)} noValidate>
        <div className="data-section-heading">
          <div>
            <h2 id="batch-form-title">{editingId === null ? "Record receipt and create batch" : `Edit batch ${editingId} dates`}</h2>
            <p>Receipts create a new batch with initial and remaining quantities set to the received amount.</p>
          </div>
          {editingId !== null && <button type="button" className="button button-outline" onClick={resetForm}><X size={15} /> Cancel edit</button>}
        </div>
        <div className="data-form-grid">
          {editingId === null && (
            <>
              <label className="field"><span>Product ID <b className="required-mark">*</b></span><input type="number" min="1" step="1" required value={form.product_id} onChange={(event) => setForm({ ...form, product_id: event.target.value })} /></label>
              <label className="field"><span>Received quantity <b className="required-mark">*</b></span><input type="number" min="0.001" step="0.001" required value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label>
            </>
          )}
          <label className="field"><span>Received date <b className="required-mark">*</b></span><input type="date" required value={form.received_at} onChange={(event) => setForm({ ...form, received_at: event.target.value })} /></label>
          <label className="field"><span>Expiry date <b className="required-mark">*</b></span><input type="date" required value={form.expiry_date} onChange={(event) => setForm({ ...form, expiry_date: event.target.value })} /></label>
        </div>
        {editingId !== null && <p className="data-note">Initial quantity: {form.quantity}. Remaining stock is changed only by stock postings.</p>}
        {formError && <div className="inline-alert form-alert" role="alert"><AlertCircle size={18} /><p>{formError}</p></div>}
        {successMessage && <p className="data-note" role="status">{successMessage}</p>}
        <div className="data-form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}{saving ? "Saving…" : editingId === null ? "Record receipt" : "Save date changes"}</button></div>
      </form>

      <form className="data-form" onSubmit={(event) => void submitPosting(event)} noValidate>
        <div className="data-section-heading">
          <div>
            <h2>Post stock movement</h2>
            <p>Sales, adjustments, and confirmed operational waste require a batch. Waste is not inferred from expiry-risk predictions.</p>
          </div>
        </div>
        <div className="data-form-grid">
          <label className="field"><span>Operation</span><select value={postingType} onChange={(event) => { setPostingType(event.target.value as typeof postingType); setWasteConfirmed(false); }}>
            <option value="sale">Sale</option><option value="adjustment">Adjustment</option><option value="waste">Confirmed waste</option>
          </select></label>
          <label className="field"><span>Posting product ID <b className="required-mark">*</b></span><input type="number" min="1" step="1" required value={postingForm.product_id} onChange={(event) => setPostingForm({ ...postingForm, product_id: event.target.value })} /></label>
          <label className="field"><span>Batch ID <b className="required-mark">*</b></span><input type="number" min="1" step="1" required value={postingForm.batch_id} onChange={(event) => setPostingForm({ ...postingForm, batch_id: event.target.value })} /></label>
          <label className="field"><span>{postingType === "adjustment" ? "Signed quantity difference" : "Quantity"} <b className="required-mark">*</b></span><input type="number" step="0.001" required value={postingForm.quantity} onChange={(event) => setPostingForm({ ...postingForm, quantity: event.target.value })} /></label>
          <label className="field"><span>Reason {postingType === "waste" && <b className="required-mark">*</b>}</span><input maxLength={255} required={postingType === "waste"} value={postingForm.reason} onChange={(event) => setPostingForm({ ...postingForm, reason: event.target.value })} /></label>
        </div>
        <p className="data-note">{postingType === "adjustment" ? "Enter a signed difference, not a physical count. Positive increases stock; negative decreases it." : postingType === "waste" ? "Record only confirmed real-world operational waste. The API creates the stock transaction and waste record together." : "Enter a positive sale quantity; the API records it as a negative stock delta."}</p>
        {postingType === "waste" && <label className="field"><span><input type="checkbox" checked={wasteConfirmed} onChange={(event) => setWasteConfirmed(event.target.checked)} /> I confirm this is actual operational waste, not a model prediction.</span></label>}
        {postingError && <div className="inline-alert form-alert" role="alert"><AlertCircle size={18} /><p>{postingError}</p></div>}
        {postingSuccess && <p className="data-note" role="status">{postingSuccess}</p>}
        <div className="data-form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}{saving ? "Posting…" : "Post stock movement"}</button></div>
      </form>

      <section className="data-table-panel" aria-labelledby="batch-list-title">
        <div className="data-section-heading"><div><h2 id="batch-list-title">Inventory batches</h2><p>{batchTotal} batch{batchTotal === 1 ? "" : "es"} returned by the API</p></div></div>
        <form className="filter-form" onSubmit={applyBatchFilters}>
          <label className="field"><span>Product ID</span><input type="number" min="1" step="1" value={filterProduct} onChange={(event) => setFilterProduct(event.target.value)} /></label>
          <label className="field"><span>Expiry from</span><input type="date" value={filterExpiryFrom} onChange={(event) => setFilterExpiryFrom(event.target.value)} /></label>
          <label className="field"><span>Expiry to</span><input type="date" value={filterExpiryTo} onChange={(event) => setFilterExpiryTo(event.target.value)} /></label>
          <button className="button button-outline" type="submit">Apply filters</button>
        </form>
        {batchError && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load inventory batches.</strong><p>{batchError}</p><button className="text-button" onClick={() => void loadBatches(batchOffset)}>Retry</button></div></div>}
        {batchLoading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading batches…</p> :
          !batchError && batches.length === 0 ? <p className="data-state">No batches have been returned for these filters.</p> :
            batches.length > 0 && (
              <>
                <div className="data-table-scroll"><table className="data-table">
                  <thead><tr><th scope="col">Batch ID</th><th scope="col">Product ID</th><th scope="col">Received</th><th scope="col">Expiry</th><th scope="col">Initial qty.</th><th scope="col">Remaining qty.</th><th scope="col">Actions</th></tr></thead>
                  <tbody>{batches.map((batch) => {
                    const status = expiryStatus(batch.expiry_date);
                    return <tr key={batch.batch_id}>
                      <td>{batch.batch_id}</td><td>{batch.product_id}</td><td>{batch.received_at}</td>
                      <td>{batch.expiry_date}{status && <small className={`expiry-badge ${status.tone}`}>{status.label}</small>}</td>
                      <td>{batch.initial_quantity}</td><td>{batch.quantity_remaining}</td>
                      <td><button className="icon-action" aria-label={`Edit batch ${batch.batch_id} dates`} onClick={() => editBatch(batch)}><Pencil size={16} /></button></td>
                    </tr>;
                  })}</tbody>
                </table></div>
                <div className="pagination"><span>Showing {batchOffset + 1}–{Math.min(batchOffset + batches.length, batchTotal)} of {batchTotal}</span><div>
                  <button className="button button-outline" disabled={batchOffset === 0 || batchLoading} onClick={() => void loadBatches(Math.max(0, batchOffset - PAGE_SIZE))}>Previous</button>
                  <button className="button button-outline" disabled={batchOffset + PAGE_SIZE >= batchTotal || batchLoading} onClick={() => void loadBatches(batchOffset + PAGE_SIZE)}>Next</button>
                </div></div>
              </>
            )}
      </section>

      <section className="data-table-panel" aria-labelledby="transactions-title">
        <div className="data-section-heading"><div><h2 id="transactions-title">Inventory transactions</h2><p>The existing list combines stock-posted and legacy ledger-only entries; its response does not label which rows changed stock.</p></div></div>
        <div className="filter-form">
          <label className="field"><span>Transaction type</span><select value={transactionType} onChange={(event) => setTransactionType(event.target.value)}>
            <option value="">All types</option><option value="receipt">Receipt</option><option value="sale">Sale</option><option value="adjustment">Adjustment</option><option value="waste">Waste</option>
          </select></label>
          <button className="button button-outline" onClick={() => void loadTransactions(0)} disabled={transactionLoading}>Apply transaction filter</button>
        </div>
        {transactionError && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load transactions.</strong><p>{transactionError}</p><button className="text-button" onClick={() => void loadTransactions(transactionOffset)}>Retry</button></div></div>}
        {transactionLoading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading transactions…</p> :
          !transactionError && transactions.length === 0 ? <p className="data-state">No transactions have been returned by the API.</p> :
            transactions.length > 0 && (
              <>
                <div className="data-table-scroll"><table className="data-table">
                  <thead><tr><th scope="col">Transaction ID</th><th scope="col">Product ID</th><th scope="col">Batch ID</th><th scope="col">Type</th><th scope="col">Quantity delta</th><th scope="col">Recorded at</th><th scope="col">Reason</th></tr></thead>
                  <tbody>{transactions.map((transaction) => <tr key={transaction.transaction_id}>
                    <td>{transaction.transaction_id}</td><td>{transaction.product_id}</td><td>{transaction.batch_id ?? "—"}</td><td>{transaction.transaction_type}</td><td>{transaction.quantity_delta}</td><td>{new Date(transaction.transaction_at).toLocaleString()}</td><td>{transaction.reason ?? "—"}</td>
                  </tr>)}</tbody>
                </table></div>
                <div className="pagination"><span>Showing {transactionOffset + 1}–{Math.min(transactionOffset + transactions.length, transactionTotal)} of {transactionTotal}</span><div>
                  <button className="button button-outline" disabled={transactionOffset === 0 || transactionLoading} onClick={() => void loadTransactions(Math.max(0, transactionOffset - PAGE_SIZE))}>Previous</button>
                  <button className="button button-outline" disabled={transactionOffset + PAGE_SIZE >= transactionTotal || transactionLoading} onClick={() => void loadTransactions(transactionOffset + PAGE_SIZE)}>Next</button>
                </div></div>
              </>
            )}
      </section>
    </section>
  );
}