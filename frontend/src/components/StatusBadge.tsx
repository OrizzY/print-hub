const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  awaiting_merchant: {
    label: 'Menunggu Persetujuan Toko',
    className: 'bg-sky-100 text-sky-800',
  },
  pending_payment: {
    label: 'Disetujui — Silakan Bayar',
    className: 'bg-amber-100 text-amber-800',
  },
  accepted: {
    label: 'Sudah Dibayar — Siap Cetak',
    className: 'bg-indigo-100 text-indigo-800',
  },
  processing: {
    label: 'Sedang Dicetak',
    className: 'bg-purple-100 text-purple-800',
  },
  ready_for_pickup: {
    label: 'Siap Diambil',
    className: 'bg-emerald-100 text-emerald-800',
  },
  completed: {
    label: 'Selesai',
    className: 'bg-green-100 text-green-800',
  },
  rejected: {
    label: 'Ditolak',
    className: 'bg-rose-100 text-rose-800',
  },
  cancelled: {
    label: 'Dibatalkan',
    className: 'bg-slate-200 text-slate-700',
  },
  held: { label: 'Dana Ditahan (Rekber)', className: 'bg-amber-100 text-amber-800' },
  released: { label: 'Dana Dilepas ke Toko', className: 'bg-emerald-100 text-emerald-800' },
  approved: { label: 'Disetujui', className: 'bg-emerald-100 text-emerald-800' },
  active: { label: 'Aktif', className: 'bg-emerald-100 text-emerald-800' },
  inactive: { label: 'Nonaktif', className: 'bg-slate-200 text-slate-700' },
  pending: { label: 'Menunggu', className: 'bg-amber-100 text-amber-800' },
  suspended: { label: 'Ditangguhkan', className: 'bg-rose-100 text-rose-800' },
  paid: { label: 'Lunas', className: 'bg-emerald-100 text-emerald-800' },
  unpaid: { label: 'Belum Dibayar', className: 'bg-amber-100 text-amber-800' },
  failed: { label: 'Gagal', className: 'bg-rose-100 text-rose-800' },
  refund_pending: { label: 'Menunggu Refund', className: 'bg-orange-100 text-orange-800' },
  refunded: { label: 'Dana Dikembalikan', className: 'bg-slate-200 text-slate-700' },
  expired: { label: 'Kedaluwarsa', className: 'bg-slate-200 text-slate-700' },
};

export function StatusBadge({ status }: { status: string }) {
  const info = STATUS_STYLES[status] ?? {
    label: status,
    className: 'bg-slate-100 text-slate-700',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border border-current/30 px-2 py-0.5 text-xs font-semibold ${info.className}`}
    >
      {info.label}
    </span>
  );
}
