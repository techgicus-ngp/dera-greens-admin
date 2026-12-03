const toDate = (v) => {
  if (!v) return null;
  const d = v?.toDate ? v.toDate() : new Date(v); // Firestore Timestamp, ISO string or Date
  return Number.isNaN(d.getTime()) ? null : d;
};
const n = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
const iso = (d) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : null);

/** Firestore doc → quotation. Same fields as the Dera Greens app. */
export function normalizeQuotation(data, id) {
  return {
    id,
    customerName: data.customerName ?? '',
    mobileNumber: data.mobileNumber ?? '',
    address: data.address ?? '',
    projectName: data.projectName ?? '',
    plotNumber: data.plotNumber ?? '',
    mouza: data.mouza ?? '',
    khNo: data.khNo ?? '',
    plotSize: n(data.plotSize),
    ratePerSqFt: n(data.ratePerSqFt),
    totalPlotAmount: n(data.totalPlotAmount),
    bookingAmount: n(data.bookingAmount),
    downPayment: n(data.downPayment),
    // Older quotations stored the balance under `loanAmount` and had no `balanceAmount`.
    loanAmount: data.balanceAmount != null ? n(data.loanAmount) : 0,
    balanceAmount: data.balanceAmount != null ? n(data.balanceAmount) : n(data.loanAmount),
    stampDutyPercent: n(data.stampDutyPercent, 6),
    stampDutyAmount: n(data.stampDutyAmount),
    registrationPercent: n(data.registrationPercent, 1),
    registrationAmount: n(data.registrationAmount),
    legalFees: n(data.legalFees),
    mutation: n(data.mutation),
    agreement: n(data.agreement),
    dataEntry: n(data.dataEntry),
    societyCharges: n(data.societyCharges),
    adminTotal: n(data.adminTotal),
    corpusFund: n(data.corpusFund),
    finalTotalAmount: n(data.finalTotalAmount),
    quotationDate: toDate(data.quotationDate) ?? new Date(),
    bookingDate: toDate(data.bookingDate),
    downPaymentDate: toDate(data.downPaymentDate),
    agreementDate: toDate(data.agreementDate),
    saleDeederDate: toDate(data.saleDeederDate), // (sic) field name kept for compatibility
    createdByUid: data.createdByUid ?? '',
    createdByName: data.createdByName ?? '',
    downPaymentPercent: n(data.downPaymentPercent, 20),
    // EMI (optional)
    emiMonths: Math.trunc(n(data.emiMonths)),
    paymentMode: data.paymentMode ?? 'Monthly',
    emiDate: data.emiDate ?? '',
    emiAmount: n(data.emiAmount),
    advanceEmi: n(data.advanceEmi),
    alternateNumber: data.alternateNumber ?? '',
    application: data.application ?? '',
    subject: data.subject ?? '',
    // Written by other clients; kept so an edit does not wipe them.
    customerAge: data.customerAge ?? '',
    nomineeName: data.nomineeName ?? '',
    nomineeAge: data.nomineeAge ?? '',
    relationWithCustomer: data.relationWithCustomer ?? '',
    profession: data.profession ?? '',
  };
}

/** Quotation → Firestore document (dates as ISO strings, `id` dropped). */
export function serializeQuotation(q) {
  const { id: _id, ...rest } = q;
  return {
    ...rest,
    quotationDate: iso(q.quotationDate) ?? new Date().toISOString(),
    bookingDate: iso(q.bookingDate),
    downPaymentDate: iso(q.downPaymentDate),
    agreementDate: iso(q.agreementDate),
    saleDeederDate: iso(q.saleDeederDate),
  };
}

export const payByDaysDate = (q, days) => {
  const d = new Date(q.quotationDate);
  d.setDate(d.getDate() + days);
  return d;
};
