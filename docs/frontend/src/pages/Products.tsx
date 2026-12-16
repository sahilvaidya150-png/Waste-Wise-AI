import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, Pencil, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { ApiError } from "../services/api";
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
  type Product,
  type ProductCreate,
} from "../services/products";

const PAGE_SIZE = 20;

type ProductForm = {
  product_id: string;
  product_name: string;
  category: string;
  shelf_life_days: string;
  selling_price: string;
  unit_cost: string;
};

const emptyForm: ProductForm = {
  product_id: "",
  product_name: "",
  category: "",
  shelf_life_days: "",
  selling_price: "",
  unit_cost: "",
};

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const loadProducts = useCallback(async (nextOffset = offset, searchTerm = search) => {
    setLoading(true);
    setLoadError(null);
    try {
      const page = searchTerm
        ? await listProducts(PAGE_SIZE, nextOffset, searchTerm)
        : await listProducts(PAGE_SIZE, nextOffset);
      setProducts(page.items);
      setTotal(page.total);
      setOffset(page.offset);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Products could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [offset, search]);

  useEffect(() => {
    void loadProducts(0);
  }, []); // Initial load only; pagination and retry call loadProducts directly.

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setFormError(null);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = searchInput.trim();
    setSearch(term);
    setOffset(0);
    void loadProducts(0, term);
  }

  function clearSearch() {
    setSearch("");
    setSearchInput("");
    setOffset(0);
    void loadProducts(0, "");
  }

  function editProduct(product: Product) {
    setForm({
      product_id: String(product.product_id),
      product_name: product.product_name,
      category: product.category,
      shelf_life_days: String(product.shelf_life_days),
      selling_price: product.selling_price,
      unit_cost: product.unit_cost,
    });
    setEditingId(product.product_id);
    setFormError(null);
    const heading = document.getElementById("product-form-title");
    if (heading && typeof heading.scrollIntoView === "function") {
      heading.scrollIntoView({ behavior: "smooth" });
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const productId = Number(form.product_id);
    const shelfLife = Number(form.shelf_life_days);
    const sellingPrice = Number(form.selling_price);
    const unitCost = Number(form.unit_cost);
    if (!editingId && (!Number.isInteger(productId) || productId <= 0)) {
      setFormError("Product ID must be a positive whole number.");
      return;
    }
    if (!Number.isInteger(shelfLife) || shelfLife < 0) {
      setFormError("Shelf life must be a non-negative whole number of days.");
      return;
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0 || !/^\d+(\.\d{1,2})?$/.test(form.selling_price)) {
      setFormError("Selling price must be a non-negative amount with up to 2 decimal places.");
      return;
    }
    if (!Number.isFinite(unitCost) || unitCost < 0 || !/^\d+(\.\d{1,2})?$/.test(form.unit_cost)) {
      setFormError("Unit cost must be a non-negative amount with up to 2 decimal places.");
      return;
    }

    setSaving(true);
    try {
      if (editingId !== null) {
        await updateProduct(editingId, {
          product_name: form.product_name.trim(),
          category: form.category.trim(),
          shelf_life_days: shelfLife,
          selling_price: form.selling_price,
          unit_cost: form.unit_cost,
        });
      } else {
        const request: ProductCreate = {
          product_id: productId,
          product_name: form.product_name.trim(),
          category: form.category.trim(),
          shelf_life_days: shelfLife,
          selling_price: form.selling_price,
          unit_cost: form.unit_cost,
        };
        await createProduct(request);
      }
      resetForm();
      await loadProducts(offset);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Product could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function removeProduct(product: Product) {
    if (!window.confirm(`Delete product “${product.product_name}”?`)) return;
    setFormError(null);
    try {
      await deleteProduct(product.product_id);
      const nextOffset = products.length === 1 && offset > 0 ? Math.max(0, offset - PAGE_SIZE) : offset;
      await loadProducts(nextOffset);
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 409
          ? `${error.message} The product record remains in the list.`
          : error instanceof Error
            ? error.message
            : "Product could not be deleted.",
      );
    }
  }

  return (
    <section className="data-page" aria-labelledby="products-title">
      <header className="data-page-heading">
        <div>
          <p className="eyebrow">DATABASE CATALOGUE</p>
          <h1 id="products-title">Products</h1>
          <p>Manage product records stored by the backend. No sample data is added automatically.</p>
        </div>
        <button className="button button-outline" onClick={() => void loadProducts(offset)} disabled={loading}>
          <RefreshCw size={16} className={loading ? "spin" : undefined} />
          {loading ? "Loading…" : "Refresh"}
        </button>
      </header>

      <form className="data-form" onSubmit={(event) => void submit(event)} noValidate>
        <div className="data-section-heading">
          <div>
            <h2 id="product-form-title">{editingId === null ? "Add a product" : `Edit product ${editingId}`}</h2>
            <p>Product IDs are supplied by the user; timestamps are managed by the backend.</p>
          </div>
          {editingId !== null && (
            <button type="button" className="button button-outline" onClick={resetForm}>
              <X size={15} /> Cancel edit
            </button>
          )}
        </div>
        <div className="data-form-grid">
          {editingId === null && (
            <label className="field">
              <span>Product ID <b className="required-mark">*</b></span>
              <input type="number" min="1" step="1" required value={form.product_id} onChange={(event) => setForm({ ...form, product_id: event.target.value })} />
            </label>
          )}
          <label className="field">
            <span>Product name <b className="required-mark">*</b></span>
            <input maxLength={255} required value={form.product_name} onChange={(event) => setForm({ ...form, product_name: event.target.value })} />
          </label>
          <label className="field">
            <span>Category <b className="required-mark">*</b></span>
            <input maxLength={100} required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
          </label>
          <label className="field">
            <span>Shelf life (days) <b className="required-mark">*</b></span>
            <input type="number" min="0" step="1" required value={form.shelf_life_days} onChange={(event) => setForm({ ...form, shelf_life_days: event.target.value })} />
          </label>
          <label className="field">
            <span>Selling price <b className="required-mark">*</b></span>
            <input type="number" min="0" step="0.01" required value={form.selling_price} onChange={(event) => setForm({ ...form, selling_price: event.target.value })} />
          </label>
          <label className="field">
            <span>Unit cost <b className="required-mark">*</b></span>
            <input type="number" min="0" step="0.01" required value={form.unit_cost} onChange={(event) => setForm({ ...form, unit_cost: event.target.value })} />
          </label>
        </div>
        {formError && <div className="inline-alert form-alert" role="alert"><AlertCircle size={18} /><p>{formError}</p></div>}
        <div className="data-form-actions">
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
            {saving ? "Saving…" : editingId === null ? "Create product" : "Save changes"}
          </button>
        </div>
      </form>

      <section className="data-table-panel" aria-labelledby="product-list-title">
        <div className="data-section-heading">
          <div><h2 id="product-list-title">Product records</h2><p>{total} product{total === 1 ? "" : "s"} reported by the API</p></div>
        </div>
        <form className="product-search-form" role="search" onSubmit={submitSearch}>
          <label htmlFor="product-search">Search products</label>
          <div className="product-search-input"><Search size={17} /><input id="product-search" type="search" placeholder="Product name or category" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></div>
          <button className="button button-outline" type="submit" disabled={loading}>Search</button>
          {search && <button className="text-button" type="button" onClick={clearSearch}>Clear search</button>}
        </form>
        {loadError && (
          <div className="inline-alert" role="alert">
            <AlertCircle size={18} /><div><strong>Could not load products.</strong><p>{loadError}</p>
              <button className="text-button" onClick={() => void loadProducts(offset)}>Retry</button>
            </div>
          </div>
        )}
        {loading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading products…</p> :
          !loadError && products.length === 0 ? <p className="data-state">No products have been returned by the API.</p> :
            products.length > 0 && (
              <>
                <div className="data-table-scroll">
                  <table className="data-table">
                    <thead><tr><th scope="col">ID</th><th scope="col">Product</th><th scope="col">Category</th><th scope="col">Shelf life</th><th scope="col">Selling price</th><th scope="col">Unit cost</th><th scope="col">Actions</th></tr></thead>
                    <tbody>{products.map((product) => (
                      <tr key={product.product_id}>
                        <td>{product.product_id}</td><td>{product.product_name}</td><td>{product.category}</td>
                        <td>{product.shelf_life_days} days</td><td>{product.selling_price}</td><td>{product.unit_cost}</td>
                        <td className="table-actions">
                          <button className="icon-action" aria-label={`Edit ${product.product_name}`} onClick={() => editProduct(product)}><Pencil size={16} /></button>
                          <button className="icon-action danger" aria-label={`Delete ${product.product_name}`} onClick={() => void removeProduct(product)}><Trash2 size={16} /></button>
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                <div className="pagination">
                  <span>Showing {offset + 1}–{Math.min(offset + products.length, total)} of {total}</span>
                  <div>
                    <button className="button button-outline" disabled={offset === 0 || loading} onClick={() => void loadProducts(Math.max(0, offset - PAGE_SIZE))}>Previous</button>
                    <button className="button button-outline" disabled={offset + PAGE_SIZE >= total || loading} onClick={() => void loadProducts(offset + PAGE_SIZE)}>Next</button>
                  </div>
                </div>
              </>
            )}
      </section>
    </section>
  );
}