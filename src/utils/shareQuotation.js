import { formatINR, formatNumber } from './format';

const slug = (s) => String(s || '').trim().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
export const pdfFileName = (q) => `Quotation-${slug(q.projectName) || 'Plot'}-${slug(q.plotNumber)}.pdf`;

/** Message that goes with the PDF (or alone, if the PDF cannot be built). */
export function shareText(q) {
  return (
    `*Quotation – ${q.projectName}*\n` +
    `Customer: ${q.customerName}\n` +
    `Plot ${q.plotNumber} · ${formatNumber(q.plotSize)} sq ft @ ${formatINR(q.ratePerSqFt)}\n` +
    `Total Plot Amount: ${formatINR(q.totalPlotAmount)}\n` +
    `Booking: ${formatINR(q.bookingAmount)}\n` +
    `Down Payment: ${formatINR(q.downPayment)}\n` +
    (q.loanAmount > 0 ? `Loan Amount: ${formatINR(q.loanAmount)}\n` : '') +
    `Balance: ${formatINR(q.balanceAmount)}`
  );
}

const whatsappUrl = (q) => {
  const digits = String(q.mobileNumber || '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits; // bare 10-digit numbers are Indian
  return `https://wa.me/${phone}?text=${encodeURIComponent(shareText(q))}`;
};

export const openWhatsAppText = (q) => window.open(whatsappUrl(q), '_blank');

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Shares the PDF file itself.
 *  - phones / browsers that can share files: the share sheet opens with the PDF
 *    attached (pick WhatsApp);
 *  - otherwise: the PDF is downloaded and WhatsApp opens with the message, so the
 *    PDF only has to be attached.
 * Returns 'shared' | 'cancelled' | 'fallback'.
 * Call it straight from the click handler, with the blob already built:
 * browsers refuse to share or open windows after a slow await.
 */
export async function sharePdfToWhatsApp(q, blob) {
  const name = pdfFileName(q);
  const file = new File([blob], name, { type: 'application/pdf' });
  const data = { files: [file], title: `Quotation – ${q.projectName}`, text: shareText(q) };

  if (navigator.canShare && navigator.canShare(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      // any other failure: fall through to download + WhatsApp
    }
  }
  download(blob, name);
  openWhatsAppText(q);
  return 'fallback';
}
