import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileX, Pencil, Printer, Share2, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { deleteQuotation, getQuotation } from '@/services/quotationService';
import { errorMessage, formatDate } from '@/utils/format';
import { usePdfBlob } from '@/hooks/usePdfBlob';
import { elementToPdfBlob } from '@/utils/quotationPdf';
import { openWhatsAppText, sharePdfToWhatsApp } from '@/utils/shareQuotation';
import { PageHeader } from '@/components/layout/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageLoader } from '@/components/ui/Spinner';
import { QuotationSheet } from './components/QuotationSheet';

function printFileName(q) {
  const safe = q.customerName.trim().replace(/[^A-Za-z0-9 _-]/g, '') || 'Quotation';
  const d = formatDate(q.quotationDate).replace(/ /g, '');
  return `Quotation_${safe}_${q.plotNumber ? `Plot${q.plotNumber}_` : ''}${d}`;
}

export default function QuotationDetailPage() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState(undefined);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  // The off-screen A4 copy of the sheet is turned into a PDF in the background,
  // so it is already built when Share is tapped.
  const pdfRef = useRef(null);
  const { blob, busy: pdfBusy, error: pdfError } = usePdfBlob(q || null, () => elementToPdfBlob(pdfRef.current));

  useEffect(() => {
    getQuotation(id).then(setQ).catch(() => setQ(null));
  }, [id]);

  if (q === undefined) return <PageLoader />;
  if (!q || (!isAdmin && q.createdByUid !== user.uid)) {
    return (
      <div className="screen">
        <PageHeader title="Quotation Preview" backTo="/quotations" />
        <EmptyState icon={FileX} title="Quotation not found" action={<Link className="btn btn-primary" to="/quotations">Back to list</Link>} />
      </div>
    );
  }

  const print = () => {
    // Browsers use document.title as the default "Save as PDF" file name.
    const prev = document.title;
    document.title = printFileName(q);
    window.print();
    setTimeout(() => { document.title = prev; }, 500);
  };

  // Nothing may be awaited before sharePdfToWhatsApp(), or the browser blocks the share sheet.
  const share = async () => {
    if (pdfError) return openWhatsAppText(q); // PDF could not be built → text-only message
    if (!blob) return toast.success('Preparing the PDF… tap Share again in a moment');
    const result = await sharePdfToWhatsApp(q, blob);
    if (result === 'fallback') toast.success('PDF downloaded. Attach it in the WhatsApp chat.');
    return undefined;
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteQuotation(q.id);
      navigate('/quotations', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  const preparing = pdfBusy && !blob;

  return (
    <div className="screen">
      <PageHeader
        title="Quotation Preview"
        backTo="/quotations"
        actions={
          <>
            {isAdmin && <Link to={`/quotations/${q.id}/edit`} className="icon-btn light" title="Edit" aria-label="Edit"><Pencil size={20} /></Link>}
            <button className="icon-btn light" onClick={print} title="Print / Save PDF" aria-label="Print"><Printer size={20} /></button>
            <button className="icon-btn light" onClick={share} title="Share PDF on WhatsApp" aria-label="Share"><Share2 size={20} /></button>
            {isAdmin && <button className="icon-btn light" onClick={() => setConfirmDelete(true)} title="Delete Quotation" aria-label="Delete"><Trash2 size={20} /></button>}
          </>
        }
      />

      <div className="detail">
        <QuotationSheet q={q} />

        <div className="qs-actions no-print">
          <button className="btn btn-outline grow" onClick={print}><Printer size={18} /> Print / Save PDF</button>
          <button className="btn btn-primary grow" onClick={share} disabled={preparing}>
            <Share2 size={18} /> {preparing ? 'Preparing PDF…' : 'Share PDF on WhatsApp'}
          </button>
        </div>
      </div>

      {/* fixed-width copy used only to make the PDF */}
      <div className="qs-offscreen" aria-hidden="true">
        <QuotationSheet q={q} fixed sheetRef={pdfRef} />
      </div>

      {confirmDelete && (
        <ConfirmDialog
          danger busy={busy} title="Delete Quotation" confirmLabel="Delete"
          message={`Delete quotation for ${q.customerName}? This cannot be undone.`}
          onConfirm={remove} onClose={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
