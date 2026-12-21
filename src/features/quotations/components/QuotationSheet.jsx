import { env } from '@/config/env';
import { formatDate, formatINR, formatNumber } from '@/utils/format';

const KV = ({ k, v, total }) => (
  <div className={`qs-kv ${total ? 'total' : ''}`}><span>{k}</span><b>{v || '—'}</b></div>
);

/** A long value wraps onto a second line, so it counts as taller when balancing the columns. */
const rowWeight = ([, v]) => 1 + (String(v ?? '').length > 22 ? 1 : 0);

/**
 * The quotation itself — the same sheet as the Dera Greens app. Used on screen, for printing,
 * and (a fixed A4-width copy) as the source of the PDF that is shared.
 *
 * Sections are not laid out in fixed rows: each one goes into whichever of the two columns is
 * shorter at that point. A section that is skipped (no loan, no EMI, no charges…) simply isn't
 * there, and nothing is left standing empty beside a tall neighbour.
 */
export function QuotationSheet({ q, fixed = false, sheetRef }) {
  const refNo = q.id ? q.id.slice(0, 8).toUpperCase() : '';
  const downPct = q.downPaymentPercent > 0 ? `${Math.round(q.downPaymentPercent)}%` : '';
  const months = q.emiMonths > 0 ? q.emiMonths : null;
  const emiAmount = q.emiAmount > 0 ? q.emiAmount : months && q.balanceAmount > 0 ? q.balanceAmount / months : 0;
  const stampReg = q.stampDutyAmount + q.registrationAmount;
  const adminCharges = q.legalFees + q.mutation + q.agreement + q.dataEntry + q.societyCharges;
  const finalTotal = q.totalPlotAmount + stampReg + adminCharges;
  const cur = formatINR;

  // [label, value, isTotal?] — falsy entries are skipped
  const defs = [
    ['Customer Details', [
      ['Name', q.customerName], ['Mobile', q.mobileNumber], ['Address', q.address],
    ]],
    ['Project Details', [
      ['Project', q.projectName], ['Plot No.', q.plotNumber],
      q.mouza && ['Mauza', q.mouza], q.khNo && ['Khasra No.', q.khNo],
      ['Plot Size', `${formatNumber(q.plotSize)} sq ft`], ['Rate', `${cur(q.ratePerSqFt)} / sq ft`],
      ['Prepared by', q.createdByName],
    ]],
    ['Plot Amount', [
      [`Total Plot Amount (${formatNumber(q.plotSize)} × ${cur(q.ratePerSqFt)})`, cur(q.totalPlotAmount)],
      ['Booking Amount', cur(q.bookingAmount)],
      [`Down Payment${downPct ? ` (${downPct})` : ''}`, cur(q.downPayment)],
      q.loanAmount > 0 && ['Loan Amount', cur(q.loanAmount)],
      ['Balance Amount', cur(q.balanceAmount), true],
    ]],
    ['EMI Details', (months || emiAmount > 0 || q.emiDate || q.advanceEmi > 0) && [
      ['Payment Mode', q.paymentMode === 'Seasonal' ? 'Seasonal' : 'Monthly EMI'],
      months && ['Tenure', `${months} Months`],
      emiAmount > 0 && ['EMI Amount', cur(emiAmount), true],
      q.emiDate && ['EMI Date', `${q.emiDate} of every month`],
      q.advanceEmi > 0 && ['Advance EMI', cur(q.advanceEmi)],
      q.alternateNumber && ['Alternate No.', q.alternateNumber],
    ]],
    ['Stamp Duty & Registration', stampReg > 0 && [
      [`Stamp Duty (${Math.round(q.stampDutyPercent)}%)`, cur(q.stampDutyAmount)],
      ['Registration', cur(q.registrationAmount)],
      ['Total', cur(stampReg), true],
    ]],
    // ['Administrative Charges', adminCharges > 0 && [
    //   q.legalFees > 0 && ['Legal Fees', cur(q.legalFees)],
    //   q.mutation > 0 && ['Mutation', cur(q.mutation)],
    //   q.agreement > 0 && ['Agreement', cur(q.agreement)],
    //   q.dataEntry > 0 && ['Data Entry', cur(q.dataEntry)],
    //   q.societyCharges > 0 && ['Society Charges', cur(q.societyCharges)],
    //   ['Total', cur(adminCharges), true],
    // ]],
    ['Payment Milestone Dates', [
      q.bookingDate && ['Booking Date', formatDate(q.bookingDate)],
      q.downPaymentDate && ['Down Payment Date', formatDate(q.downPaymentDate)],
      q.agreementDate && ['Agreement Date', formatDate(q.agreementDate)],
      q.saleDeederDate && ['Sale Deed Date', formatDate(q.saleDeederDate)],
    ]],
    ['Notes', [
      q.subject && ['Subject', q.subject],
      q.application && ['Application', q.application],
    ]],
  ];
  const sections = defs
    .map(([title, rows], order) => ({ title, order, rows: (rows || []).filter(Boolean) }))
    .filter((sec) => sec.rows.length > 0);

  // each section goes to the shorter column (ties → left); `order` restores reading order on phones
  const cols = [{ h: 0, items: [] }, { h: 0, items: [] }];
  sections.forEach((sec) => {
    const col = cols[0].h <= cols[1].h ? cols[0] : cols[1];
    col.items.push(sec);
    col.h += 2 + sec.rows.reduce((sum, r) => sum + rowWeight(r), 0);
  });

  return (
    <div className={`qs-sheet ${fixed ? 'qs-fixed' : ''}`} ref={sheetRef}>
      <div className="qs-head">
        <img src="/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <div className="qs-title">
          <h2>{q.projectName ? q.projectName.toUpperCase() : env.companyName.toUpperCase()}</h2>
          <div>{env.companyTagline}</div>
        </div>
        <div className="qs-meta">
          <span className="qs-badge">QUOTATION</span>
          <div>{formatDate(q.quotationDate)}</div>
          {refNo && <small>Ref: {refNo}</small>}
        </div>
      </div>

      <div className="qs-cols">
        {cols.map((col, i) => (
          <div className="qs-col" key={i}>
            {col.items.map((sec) => (
              <div className="qs-sec" key={sec.title} style={{ order: sec.order }}>
                <h5>{sec.title}</h5>
                {sec.rows.map(([k, v, total]) => <KV key={k} k={k} v={v} total={total} />)}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="qs-grand"><span>FINAL TOTAL AMOUNT</span><span>{cur(finalTotal)}</span></div>
      <div className="qs-sign"><div>Customer Signature</div><div>Authorized Signature</div></div>
    </div>
  );
}
