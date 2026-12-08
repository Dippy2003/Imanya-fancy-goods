export const formatCurrency = (val: number): string => {
  const rounded = Math.round(val || 0);
  return 'Rs. ' + new Intl.NumberFormat('en-LK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rounded);
};

export const formatInteger = (val: number): string => {
  const rounded = Math.round(val || 0);
  return new Intl.NumberFormat('en-LK', {
    maximumFractionDigits: 0,
  }).format(rounded);
};

export const formatDate = (dateStr: string): string => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    const dateFormat = localStorage.getItem('imanya-date-format') || 'DD/MM/YYYY';
    const timeFormat = localStorage.getItem('imanya-time-format') || '24-hour';
    const datePart = dateFormat === 'YYYY-MM-DD'
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const timePart = d.toLocaleTimeString('en-LK', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: timeFormat === '12-hour',
    });
    return `${datePart}, ${timePart}`;
  } catch {
    return dateStr;
  }
};

export const getStatusBadgeClass = (status: string): string => {
  switch (status?.toUpperCase()) {
    case 'COMPLETED':
    case 'PAYMENT_VERIFIED':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'SHIPPED':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'CONFIRMED':
    case 'ORDERED':
    case 'RECEIPT_RECEIVED':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'PROCESSING':
    case 'PARTIALLY_RECEIVED':
    case 'PAYMENT_PENDING':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'PENDING':
    case 'DRAFT':
      return 'bg-gray-100 text-gray-800 border-gray-200';
    case 'CANCELLED':
    case 'PAYMENT_REJECTED':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
};
