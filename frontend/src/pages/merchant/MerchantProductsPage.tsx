import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../api/client';
import type { Category, Product } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents';
import {
  calculateOrderBreakdown,
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
} from '../../utils/format';

export function MerchantProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [estDuration, setEstDuration] = useState('30 menit');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [saving, setSaving] = useState(false);

  async function loadData(silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const [prodRes, catRes] = await Promise.all([
        apiRequest<Product[]>('/merchant/products'),
        apiRequest<Category[]>('/categories'),
      ]);
      setProducts(prodRes.data ?? []);
      const cats = catRes.data ?? [];
      setCategories(cats);
      if (cats.length > 0 && categoryId === 0) {
        setCategoryId(cats[0].id);
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Gagal memuat layanan toko.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  useRealtimeEvents(['product_updated'], () => {
    void loadData(true);
  });

  function resetForm() {
    setEditingId(null);
    setName('');
    setDescription('');
    setPriceInput('');
    setEstDuration('30 menit');
    setStatus('active');
    if (categories.length > 0) setCategoryId(categories[0].id);
  }

  function startEdit(product: Product) {
    setEditingId(product.id);
    setCategoryId(product.categoryId);
    setName(product.name);
    setDescription(product.description ?? '');
    setPriceInput(formatRupiahInput(product.price));
    setEstDuration(product.estDuration ?? '');
    setStatus(product.status);
    setMessage('');
    setError('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const numericPrice = parseRupiahInput(priceInput);
    if (!priceInput.trim() || numericPrice <= 0) {
      setError('Masukkan tarif toko yang valid (lebih dari Rp. 0).');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const payload = {
        category_id: categoryId,
        name,
        description: description.trim() || undefined,
        price: numericPrice,
        est_duration: estDuration.trim() || undefined,
        status,
      };

      if (editingId) {
        await apiRequest(`/merchant/products/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMessage('Layanan cetak berhasil diperbarui.');
      } else {
        await apiRequest('/merchant/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage('Layanan cetak baru berhasil ditambahkan.');
      }

      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan layanan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest(`/merchant/products/${id}`, { method: 'DELETE' });
      setMessage(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus layanan.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl font-extrabold text-slate-900">Kelola Layanan Cetak</h1>
      <p className="mt-1 text-sm text-slate-600">
        Tambah, perbarui tarif, atau nonaktifkan layanan cetak toko Anda.
      </p>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}
      {message && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="h-fit space-y-4 ticket p-5"
        >
          <h2 className="text-base font-bold text-slate-900">
            {editingId ? 'Edit Layanan' : 'Tambah Layanan Baru'}
          </h2>

          <div>
            <label htmlFor="cat" className="block text-sm font-medium text-slate-700">
              Kategori
            </label>
            <select
              id="cat"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-name" className="block text-sm font-medium text-slate-700">
              Nama Layanan
            </label>
            <input
              id="prod-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mis. Print Warna A4"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-price" className="block text-sm font-medium text-slate-700">
                Tarif Toko (Rp)
              </label>
              <input
                id="prod-price"
                type="text"
                inputMode="numeric"
                required
                value={priceInput}
                onChange={(e) => setPriceInput(formatRupiahInput(e.target.value))}
                placeholder="Rp. 500"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prod-status" className="block text-sm font-medium text-slate-700">
                Status
              </label>
              <select
                id="prod-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
            Harga toko bersih: <strong>{formatRupiah(parseRupiahInput(priceInput))}</strong>. Saat
            checkout, sistem menambahkan pajak / biaya admin 5% (
            <strong>+{formatRupiah(calculateOrderBreakdown(parseRupiahInput(priceInput)).adminFee)}</strong>
            ) di atas harga toko → tampil ke customer{' '}
            <strong>{formatRupiah(calculateOrderBreakdown(parseRupiahInput(priceInput)).total)}</strong>.
          </div>

          <div>
            <label htmlFor="prod-dur" className="block text-sm font-medium text-slate-700">
              Estimasi Pengerjaan
            </label>
            <input
              id="prod-dur"
              value={estDuration}
              onChange={(e) => setEstDuration(e.target.value)}
              placeholder="30 menit"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prod-desc" className="block text-sm font-medium text-slate-700">
              Deskripsi
            </label>
            <textarea
              id="prod-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Layanan'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-2">
          {loading ? (
            <p className="text-sm text-slate-500">Memuat daftar layanan...</p>
          ) : products.length === 0 ? (
            <div className="ticket p-8 text-center text-sm text-slate-500">
              Belum ada layanan di toko Anda.
            </div>
          ) : (
            <div className="space-y-3">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="flex flex-wrap items-center justify-between gap-4 ticket p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{product.name}</h3>
                      <StatusBadge status={product.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {product.category?.name} • {formatRupiah(product.price)}
                      {product.estDuration ? ` • ${product.estDuration}` : ''}
                    </p>
                    {product.description && (
                      <p className="mt-1 text-xs text-slate-600">{product.description}</p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(product)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(product.id)}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
