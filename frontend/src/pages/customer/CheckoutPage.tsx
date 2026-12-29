import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import type { MerchantDetail } from '../../api/types';
import {
  calculateEstimatedSubtotal,
  calculateOrderBreakdown,
  FINISHING_OPTIONS,
  formatRupiah,
} from '../../utils/format';
import {
  clearCheckoutDraft,
  loadCheckoutDraft,
  saveCheckoutDraft,
} from '../../utils/storage';

export function CheckoutPage() {
  const { merchantId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [merchant, setMerchant] = useState<MerchantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const initialDraft = merchantId ? loadCheckoutDraft(merchantId) : null;

  const [selectedProductId, setSelectedProductId] = useState<number>(
    Number(searchParams.get('productId')) || initialDraft?.selectedProductId || 0
  );
  const [paperSize, setPaperSize] = useState(initialDraft?.paperSize ?? 'A4');
  const [printSide, setPrintSide] = useState<'single_sided' | 'double_sided'>(
    initialDraft?.printSide ?? 'single_sided'
  );
  const [pageCount, setPageCount] = useState(initialDraft?.pageCount ?? 10);
  const [quantity, setQuantity] = useState(initialDraft?.quantity ?? 1);
  const [finishing, setFinishing] = useState(initialDraft?.finishing ?? 'none');
  const [notes, setNotes] = useState(initialDraft?.notes ?? '');

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [uploadedDoc, setUploadedDoc] = useState<{ id: number; file_name: string } | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function loadMerchant() {
      setLoading(true);
      try {
        const res = await apiRequest<MerchantDetail>(`/merchants/${merchantId}`);
        const detail = res.data ?? null;
        setMerchant(detail);
        if (detail && detail.products.length > 0) {
          const requestedId = Number(searchParams.get('productId'));
          const found = detail.products.find((p) => p.id === requestedId);
          setSelectedProductId(found ? found.id : detail.products[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat toko.');
      } finally {
        setLoading(false);
      }
    }
    void loadMerchant();
  }, [merchantId, searchParams]);

  useEffect(() => {
    if (!merchantId) return;
    saveCheckoutDraft(merchantId, {
      selectedProductId,
      paperSize,
      printSide,
      pageCount,
      quantity,
      finishing,
      notes,
      paymentMethod: 'wallet_escrow',
    });
  }, [merchantId, selectedProductId, paperSize, printSide, pageCount, quantity, finishing, notes]);

  const selectedProduct = merchant?.products.find((p) => p.id === selectedProductId) ?? null;

  const estimatedSubtotal = selectedProduct
    ? calculateEstimatedSubtotal({
        unitPrice: selectedProduct.price,
        pageCount: Math.max(1, pageCount),
        quantity: Math.max(1, quantity),
        finishing,
      })
    : 0;
  const priceBreakdown = calculateOrderBreakdown(estimatedSubtotal);

  const alreadyUploaded = Boolean(pdfFile && uploadedDoc && uploadedFile === pdfFile);

  async function handleUploadPdf() {
    if (!pdfFile) {
      setError('Pilih file PDF terlebih dahulu.');
      return;
    }
    // Pagar anti-upload berulang: file yang sama tidak diunggah dua kali.
    if (uploading || (uploadedDoc && uploadedFile === pdfFile)) return;
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', pdfFile);
      formData.append('page_count', String(Math.max(1, pageCount)));

      const res = await apiRequest<{ id: number; file_name: string }>('/documents/upload', {
        method: 'POST',
        body: formData,
      });
      setUploadedDoc(res.data ?? null);
      setUploadedFile(pdfFile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah file PDF.');
    } finally {
      setUploading(false);
    }
  }

  async function handleCreateOrder(e: FormEvent) {
    e.preventDefault();
    if (!merchant || !selectedProduct) return;
    if (selectedProduct.requiresDocument && !uploadedDoc) {
      setError('Silakan unggah file PDF terlebih dahulu sebelum mengajukan pesanan.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const orderRes = await apiRequest<{ order_id: number }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          merchant_id: merchant.id,
          items: [
            {
              product_id: selectedProduct.id,
              ...(uploadedDoc ? { document_id: uploadedDoc.id } : {}),
              quantity,
              specifications: {
                paper_size: paperSize,
                print_side: printSide,
                page_count: pageCount,
                finishing,
                notes: notes.trim() || undefined,
              },
            },
          ],
        }),
      });

      if (merchantId) {
        clearCheckoutDraft(merchantId);
      }

      navigate(`/orders/${orderRes.data!.order_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan pesanan.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-500">Memuat...</div>;
  }

  if (!merchant) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-rose-700">
        {error || 'Percetakan tidak ditemukan.'}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link to={`/merchants/${merchant.id}`} className="text-sm text-indigo-600 hover:underline">
        &larr; Kembali ke {merchant.storeName}
      </Link>

      <h1 className="mt-3 text-4xl font-extrabold text-slate-900">Ajukan Pesanan Cetak</h1>
      <p className="text-sm text-slate-600">Toko tujuan: {merchant.storeName}</p>

      <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
        <strong>Alur Aman Rekening Bersama:</strong> Anda mengajukan pesanan &amp; file PDF dulu.
        Pembayaran ke <strong>Rekening Bersama</strong> baru dibuka setelah toko memeriksa file dan
        menyetujui pesanan Anda.
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      <form onSubmit={handleCreateOrder} className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 ticket p-6 lg:col-span-2">
          <div>
            <label htmlFor="product" className="block text-sm font-medium text-slate-700">
              Pilih Layanan Cetak
            </label>
            <select
              id="product"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {merchant.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatRupiah(p.price)} / halaman
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/50 p-6 text-center focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-offset-2">
            <label htmlFor="pdf-file" className="block cursor-pointer">
              <svg
                aria-hidden="true"
                className="mx-auto h-10 w-10 text-indigo-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
              >
                <path d="M12 16V4m0 0 4 4m-4-4L8 8" />
                <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
              </svg>
              <span className="mt-2 block text-base font-semibold text-slate-800">
                Pilih File PDF
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                Format wajib .pdf (maks. 20 MB). Toko akan memeriksa file ini sebelum menyetujui.
              </span>
              <span className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700">
                Pilih File
              </span>
              <input
                ref={pdfInputRef}
                id="pdf-file"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setUploadedDoc(null);
                  setUploadedFile(null);
                  setFileError('');
                  if (file && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
                    setPdfFile(null);
                    setFileError('File bukan PDF. Pilih file berformat .pdf.');
                    return;
                  }
                  if (file && file.size > 20 * 1024 * 1024) {
                    setPdfFile(null);
                    setFileError('Ukuran file melebihi 20 MB. Pilih file PDF yang lebih kecil.');
                    return;
                  }
                  setPdfFile(file);
                }}
                className="sr-only"
              />
            </label>

            {fileError && (
              <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
                {fileError}
              </p>
            )}

            {pdfFile && !uploadedDoc && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-700">
                <span className="font-medium">
                  {pdfFile.name} ({(pdfFile.size / (1024 * 1024)).toFixed(2)} MB)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPdfFile(null);
                    setUploadedFile(null);
                    setFileError('');
                    if (pdfInputRef.current) pdfInputRef.current.value = '';
                  }}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 sm:min-h-0"
                >
                  Hapus / Ganti File
                </button>
              </div>
            )}

            <div className="mt-4">
              <button
                type="button"
                disabled={!pdfFile || uploading || alreadyUploaded}
                onClick={handleUploadPdf}
                className="min-h-11 w-full shrink-0 rounded-lg bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {uploading ? 'Mengunggah...' : alreadyUploaded ? 'Sudah Terunggah ✓' : 'Unggah PDF'}
              </button>
              {!pdfFile && !fileError && (
                <p className="mt-2 text-xs text-slate-500">Pilih file terlebih dahulu</p>
              )}
            </div>

            {uploadedDoc && (
              <p className="mt-3 text-sm font-medium text-emerald-700">
                ✓ Terunggah: {uploadedDoc.file_name} (ID #{uploadedDoc.id})
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="paper-size" className="block text-sm font-medium text-slate-700">
                Ukuran Kertas
              </label>
              <select
                id="paper-size"
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="A4">A4</option>
                <option value="F4">F4 / Folio</option>
                <option value="A3">A3</option>
                <option value="Letter">Letter</option>
              </select>
            </div>

            <div>
              <label htmlFor="print-side" className="block text-sm font-medium text-slate-700">
                Sisi Cetak
              </label>
              <select
                id="print-side"
                value={printSide}
                onChange={(e) => setPrintSide(e.target.value as 'single_sided' | 'double_sided')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="single_sided">Satu Sisi</option>
                <option value="double_sided">Bolak-Balik</option>
              </select>
            </div>

            <div>
              <label htmlFor="page-count" className="block text-sm font-medium text-slate-700">
                Jumlah Halaman
              </label>
              <input
                id="page-count"
                type="number"
                min={1}
                required
                value={pageCount}
                onChange={(e) => setPageCount(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="quantity" className="block text-sm font-medium text-slate-700">
                Jumlah Rangkap
              </label>
              <input
                id="quantity"
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="finishing" className="block text-sm font-medium text-slate-700">
              Finishing / Jilid
            </label>
            <select
              id="finishing"
              value={finishing}
              onChange={(e) => setFinishing(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {FINISHING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} {opt.fee > 0 ? `(+${formatRupiah(opt.fee)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-slate-700">
              Catatan Khusus (opsional)
            </label>
            <textarea
              id="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Halaman 1-2 dicetak berwarna, cover mika bening"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <aside className="ticket h-fit p-6 lg:sticky lg:top-20">
          <h2 className="text-lg font-bold text-slate-900">Ringkasan Pengajuan</h2>
          {selectedProduct && (
            <dl className="mt-4 space-y-2 text-sm [&_dd]:shrink-0 [&_dd]:text-right [&_div]:gap-3">
              <div className="flex justify-between">
                <dt className="text-slate-600">Layanan</dt>
                <dd className="text-right font-medium">{selectedProduct.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Tarif Dasar</dt>
                <dd>{formatRupiah(selectedProduct.price)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Halaman × Rangkap</dt>
                <dd>
                  {pageCount} hal × {quantity}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="text-slate-600">Subtotal Layanan (Harga Toko)</dt>
                <dd data-testid="estimated-subtotal">{formatRupiah(priceBreakdown.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  Biaya Admin / Pajak ({priceBreakdown.adminFeeRate}%)
                </dt>
                <dd data-testid="estimated-admin-fee" className="text-amber-700">
                  + {formatRupiah(priceBreakdown.adminFee)}
                </dd>
              </div>
              <div className="tear flex items-baseline justify-between pt-3 text-base font-bold">
                <dt>Total Bayar</dt>
                <dd className="display whitespace-nowrap text-3xl font-extrabold" data-testid="estimated-total">
                  {formatRupiah(priceBreakdown.total)}
                </dd>
              </div>
            </dl>
          )}
          <p className="mt-3 text-xs text-slate-500">
            * Total sudah termasuk pajak / biaya admin platform {priceBreakdown.adminFeeRate}% di
            atas harga toko.
          </p>

          <button
            type="submit"
            disabled={submitting || !selectedProduct}
            className="mt-6 w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Mengirim Pengajuan...' : 'Ajukan Pesanan ke Toko'}
          </button>
        </aside>
      </form>
    </div>
  );
}
