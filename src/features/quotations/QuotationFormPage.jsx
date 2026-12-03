import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { RotateCcw, Save, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  BOOKING_AMOUNT_TIERS, DOWN_PAYMENT_OPTIONS, EMI_MONTH_OPTIONS, PAYMENT_MODES, QUOTATION_DEFAULTS,
} from '@/config/constants';
import { createQuotation, getQuotation, updateQuotation } from '@/services/quotationService';
import { calcQuotation } from '@/utils/quotationCalc';
import { errorMessage, formatINR, fromDateInput, parseNum, toDateInput } from '@/utils/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { Field } from '@/components/ui/Field';
import { PageLoader, Spinner } from '@/components/ui/Spinner';
import { PlotPicker } from './components/PlotPicker';

/** Loads the quotation when editing, then renders the form. */
export default function QuotationFormPage() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const [existing, setExisting] = useState(id ? undefined : null);

  useEffect(() => {
    if (!id) return;
    getQuotation(id).then(setExisting).catch(() => setExisting(null));
  }, [id]);

  if (id && !isAdmin) return <Navigate to={`/quotations/${id}`} replace />;
  if (existing === undefined) return <PageLoader />;
  if (id && !existing) return <Navigate to="/quotations" replace />;
  return <QuotationForm existing={existing} user={user} />;
}

const Section = ({ title, children }) => (
  <section className="card form-section">
    <h3>{title}</h3>
    {children}
  </section>
);

const round0 = (x) => String(Math.round(x));

/** A number the form works out, which can be typed over and reset to the automatic value. */
function AutoNumber({ label, value, onChange, onReset, resetHint, tone = 'auto-green' }) {
  return (
    <Field label={label}>
      <div className="input-affix">
        <input className={tone} type="number" min="0" step="any" value={value} onChange={(e) => onChange(e.target.value)} />
        {onReset ? (
          <button type="button" className="icon-btn" title={resetHint} onClick={onReset}><RotateCcw size={16} /></button>
        ) : (
          <span className="icon-btn" title="Auto-calculated — type to override"><Sparkles size={14} /></span>
        )}
      </div>
    </Field>
  );
}

const Chip = ({ on, onClick, children }) => (
  <button type="button" className={`opt-chip ${on ? 'on' : ''}`} onClick={onClick}>{children}</button>
);

const D = QUOTATION_DEFAULTS;

function initialState(e) {
  if (!e) {
    return {
      customerName: '', mobileNumber: '', address: '', projectName: '', plotNumber: '', mouza: '', khNo: '',
      plotSize: '', ratePerSqFt: '', bookingAmount: String(D.bookingAmount), loanAmount: '',
      stampDutyPercent: String(D.stampDutyPercent), legalFees: String(D.legalFees), mutation: String(D.mutation),
      agreement: String(D.agreement), dataEntry: String(D.dataEntry), societyCharges: String(D.societyCharges),
      alternateNumber: '', application: '', subject: '', advanceEmi: '',
    };
  }
  const s = (v) => (v == null ? '' : String(v));
  return {
    customerName: e.customerName, mobileNumber: e.mobileNumber, address: e.address,
    projectName: e.projectName, plotNumber: e.plotNumber, mouza: e.mouza, khNo: e.khNo,
    plotSize: s(e.plotSize), ratePerSqFt: s(e.ratePerSqFt), bookingAmount: s(e.bookingAmount),
    loanAmount: e.loanAmount > 0 ? String(e.loanAmount) : '',
    stampDutyPercent: s(e.stampDutyPercent), legalFees: s(e.legalFees), mutation: s(e.mutation),
    agreement: s(e.agreement), dataEntry: s(e.dataEntry), societyCharges: s(e.societyCharges),
    alternateNumber: e.alternateNumber, application: e.application, subject: e.subject,
    advanceEmi: e.advanceEmi > 0 ? String(e.advanceEmi) : '',
  };
}

function QuotationForm({ existing, user }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [f, setF] = useState(() => initialState(existing));
  const [plot, setPlot] = useState(null); // { mapId, mapName, plot }
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const [downOption, setDownOption] = useState(existing ? `${Math.round(existing.downPaymentPercent)}%` : D.downPaymentOption);
  const [manualDown, setManualDown] = useState(() => {
    if (!existing || !(existing.downPaymentPercent > 0)) return null;
    const auto = (existing.totalPlotAmount * existing.downPaymentPercent) / 100 - existing.bookingAmount;
    return Math.abs(existing.downPayment - auto) > 1 ? String(Math.round(existing.downPayment)) : null;
  });
  const [totalOverride, setTotalOverride] = useState(null);
  const [useLoan, setUseLoan] = useState(!!existing && existing.loanAmount > 0);
  const [useEmi, setUseEmi] = useState(
    !!existing && (existing.emiMonths > 0 || existing.emiAmount > 0 || !!existing.emiDate || existing.advanceEmi > 0
      || !!existing.alternateNumber || !!existing.application || !!existing.subject),
  );
  const [emiMonths, setEmiMonths] = useState(existing?.emiMonths > 0 ? existing.emiMonths : null);
  const [manualEmi, setManualEmi] = useState(existing && !(existing.emiMonths > 0) && existing.emiAmount > 0 ? String(existing.emiAmount) : null);
  const [emiDate, setEmiDate] = useState(existing?.emiDate ?? '');
  const [paymentMode, setPaymentMode] = useState(existing?.paymentMode ?? 'Monthly');
  const [quotationDate, setQuotationDate] = useState(existing?.quotationDate ?? new Date());
  const [dates, setDates] = useState({
    booking: existing?.bookingDate ?? null, down: existing?.downPaymentDate ?? null,
    agreement: existing?.agreementDate ?? null, saleDeed: existing?.saleDeederDate ?? null,
  });

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setDate = (k) => (e) => setDates((s) => ({ ...s, [k]: fromDateInput(e.target.value) }));

  const downPct = parseFloat(downOption) || 20;
  const calc = useMemo(
    () => calcQuotation({
      plotSize: f.plotSize, rate: f.ratePerSqFt, booking: f.bookingAmount, loanAmount: useLoan ? f.loanAmount : '',
      stampDutyPercent: f.stampDutyPercent, legalFees: f.legalFees, mutation: f.mutation, agreement: f.agreement,
      dataEntry: f.dataEntry, societyCharges: f.societyCharges,
      downPaymentPercent: downPct, manualDownPayment: manualDown, totalOverride,
    }),
    [f, useLoan, downPct, manualDown, totalOverride],
  );
  const downShown = manualDown ?? (calc.total > 0 ? round0(calc.down) : '');
  const emiShown = !useEmi ? '' : manualEmi ?? (emiMonths && calc.balance > 0 ? round0(calc.balance / emiMonths) : '');
  const bookingNow = Math.round(parseNum(f.bookingAmount));

  const selectPlot = (m) => {
    setPlot(m);
    setTotalOverride(null);
    setF((s) => ({ ...s, plotNumber: m.plot.plotNo, plotSize: round0(m.plot.areaSqFt), projectName: m.mapName }));
  };
  const clearPlot = () => {
    setPlot(null);
    setManualDown(null);
    setTotalOverride(null);
    setF((s) => ({ ...s, plotNumber: '', plotSize: '', projectName: '' }));
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const errs = {};
    ['customerName', 'mobileNumber', 'projectName', 'plotNumber', 'plotSize', 'ratePerSqFt'].forEach((k) => {
      if (!String(f[k]).trim()) errs[k] = 'Required';
    });
    setErrors(errs);
    if (Object.keys(errs).length) return toast.error('Please fill the required fields');
    if (!plot && !existing) return toast.error('Please search and select a plot first');

    const q = {
      ...(existing || {}), // keeps fields this form does not edit
      customerName: f.customerName.trim(),
      mobileNumber: f.mobileNumber.trim(),
      address: f.address.trim(),
      projectName: f.projectName.trim(),
      plotNumber: f.plotNumber.trim(),
      mouza: f.mouza.trim(),
      khNo: f.khNo.trim(),
      plotSize: parseNum(f.plotSize),
      ratePerSqFt: parseNum(f.ratePerSqFt),
      totalPlotAmount: calc.total,
      bookingAmount: parseNum(f.bookingAmount),
      downPayment: parseNum(downShown),
      loanAmount: calc.loan,
      balanceAmount: calc.balance,
      stampDutyPercent: parseNum(f.stampDutyPercent, 6),
      stampDutyAmount: calc.stampDuty,
      registrationPercent: 0,
      registrationAmount: calc.registration,
      legalFees: parseNum(f.legalFees),
      mutation: parseNum(f.mutation),
      agreement: parseNum(f.agreement),
      dataEntry: parseNum(f.dataEntry),
      societyCharges: parseNum(f.societyCharges),
      adminTotal: calc.adminTotal,
      finalTotalAmount: calc.finalTotal,
      downPaymentPercent: downPct,
      quotationDate: quotationDate ?? new Date(),
      bookingDate: dates.booking,
      downPaymentDate: dates.down,
      agreementDate: dates.agreement,
      saleDeederDate: dates.saleDeed,
      createdByUid: existing?.createdByUid || user.uid,
      createdByName: existing?.createdByName || user.name,
      // EMI is optional: with it switched off nothing EMI-related is saved
      emiMonths: useEmi ? emiMonths ?? 0 : 0,
      paymentMode: useEmi ? paymentMode : 'Monthly',
      emiDate: useEmi ? emiDate : '',
      emiAmount: useEmi ? parseNum(emiShown) : 0,
      advanceEmi: useEmi ? parseNum(f.advanceEmi) : 0,
      alternateNumber: useEmi ? f.alternateNumber.trim() : '',
      application: useEmi ? f.application.trim() : '',
      subject: useEmi ? f.subject.trim() : '',
    };

    setSaving(true);
    try {
      const id = existing ? (await updateQuotation(existing.id, q), existing.id) : await createQuotation(q);
      navigate(`/quotations/${id}`, { replace: true });
    } catch (e) {
      toast.error(`Error saving: ${errorMessage(e)}`);
      setSaving(false);
    }
    return undefined;
  };

  const plotLocked = !!plot;
  const err = (k) => errors[k];
  const downOptions = DOWN_PAYMENT_OPTIONS.some(([v]) => v === downOption)
    ? DOWN_PAYMENT_OPTIONS
    : [...DOWN_PAYMENT_OPTIONS, [downOption, `${downOption} - Down Payment`]];

  return (
    <div className="screen">
      <PageHeader
        title={existing ? 'Edit Quotation' : 'New Quotation'}
        actions={
          <button form="quotation-form" className="btn btn-light" disabled={saving}>
            {saving ? <Spinner size={18} /> : <Save size={18} />} {saving ? 'Saving…' : 'Save'}
          </button>
        }
      />

      <form id="quotation-form" className="form-page" onSubmit={submit} noValidate>
        <Section title="Find Plot">
          <PlotPicker selected={plot} onSelect={selectPlot} onClear={clearPlot} defaultQuery={existing?.plotNumber ?? ''} />
        </Section>

        <Section title="Customer Details">
          <Field label="Customer Name *" error={err('customerName')}><input value={f.customerName} onChange={set('customerName')} /></Field>
          <Field label="Mobile Number *" error={err('mobileNumber')}><input value={f.mobileNumber} onChange={set('mobileNumber')} inputMode="tel" /></Field>
          <Field label="Address"><textarea rows={2} value={f.address} onChange={set('address')} /></Field>
        </Section>

        <Section title="Project Details">
          <Field label="Project Name *" error={err('projectName')}><input value={f.projectName} onChange={set('projectName')} readOnly={plotLocked} /></Field>
          <Field label="Plot Number *" error={err('plotNumber')}><input value={f.plotNumber} onChange={set('plotNumber')} readOnly={plotLocked} /></Field>
          <div className="grid-2">
            <Field label="Mauza"><input value={f.mouza} onChange={set('mouza')} /></Field>
            <Field label="Khasra No. (KH No.)"><input value={f.khNo} onChange={set('khNo')} /></Field>
          </div>
        </Section>

        <Section title="Plot Amount">
          <div className="grid-2">
            <Field label="Plot Size (sq ft) *" error={err('plotSize')}>
              <input
                type="number" min="0" step="any" value={f.plotSize} readOnly={plotLocked}
                onChange={(e) => { set('plotSize')(e); setTotalOverride(null); }}
              />
            </Field>
            <Field label="Rate / sq ft *" error={err('ratePerSqFt')}>
              <input
                type="number" min="0" step="any" value={f.ratePerSqFt}
                onChange={(e) => { set('ratePerSqFt')(e); setTotalOverride(null); }}
              />
            </Field>
          </div>
          <AutoNumber
            label="Total Plot Amount"
            value={totalOverride ?? (calc.total ? round0(calc.total) : '')}
            onChange={setTotalOverride}
            onReset={totalOverride != null ? () => setTotalOverride(null) : undefined}
            resetHint="Reset to size × rate"
          />

          <div className="opt-block">
            <span className="field-label">Booking (Token) Amount</span>
            <div className="opt-row">
              {BOOKING_AMOUNT_TIERS.map(([amt, days]) => (
                <Chip key={amt} on={bookingNow === amt} onClick={() => setF((s) => ({ ...s, bookingAmount: String(amt) }))}>
                  ₹{amt} · {days}d
                </Chip>
              ))}
            </div>
            <Field label="Booking Amount" hint="Token holds the plot for the shown number of days from booking.">
              <input type="number" min="0" step="any" value={f.bookingAmount} onChange={set('bookingAmount')} />
            </Field>
          </div>

          <Field label="Down Payment %">
            <select value={downOption} onChange={(e) => { setDownOption(e.target.value); setManualDown(null); }}>
              {downOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <AutoNumber
            label={`Down Payment (${downOption} of Total − Booking — editable)`}
            value={downShown}
            onChange={setManualDown}
            onReset={manualDown != null ? () => setManualDown(null) : undefined}
            resetHint={`Reset to ${downOption} auto`}
          />

          <div className="opt-row">
            <Chip on={useLoan} onClick={() => setUseLoan(!useLoan)}>
              {useLoan ? '✓ Loan amount added' : '+ Add loan amount (optional)'}
            </Chip>
          </div>
          {useLoan && (
            <Field label="Loan Amount">
              <input type="number" min="0" step="any" value={f.loanAmount} onChange={set('loanAmount')} />
            </Field>
          )}
          <Field label={useLoan ? 'Balance Amount (Total − Booking − Down Payment − Loan)' : 'Balance Amount (Total − Booking − Down Payment)'}>
            <input className="auto" value={calc.balance ? formatINR(calc.balance) : ''} readOnly />
          </Field>
        </Section>

        <Section title="Stamp Duty & Registration">
          <div className="grid-2">
            <Field label="Stamp Duty %"><input type="number" min="0" step="any" value={f.stampDutyPercent} onChange={set('stampDutyPercent')} /></Field>
            <Field label="Stamp Duty Amount"><input className="auto" value={formatINR(calc.stampDuty)} readOnly /></Field>
          </div>
          <Field label="Registration Amount (1% if ≤ ₹30L, else ₹30,000)"><input className="auto" value={formatINR(calc.registration)} readOnly /></Field>
        </Section>

        <Section title="Administrative Charges">
          <div className="grid-2">
            <Field label="Legal Fees"><input type="number" min="0" step="any" value={f.legalFees} onChange={set('legalFees')} /></Field>
            <Field label="Mutation"><input type="number" min="0" step="any" value={f.mutation} onChange={set('mutation')} /></Field>
            <Field label="Agreement"><input type="number" min="0" step="any" value={f.agreement} onChange={set('agreement')} /></Field>
            <Field label="Data Entry"><input type="number" min="0" step="any" value={f.dataEntry} onChange={set('dataEntry')} /></Field>
          </div>
          <Field label="Society Charges"><input type="number" min="0" step="any" value={f.societyCharges} onChange={set('societyCharges')} /></Field>
          <Field label="Admin Charges Total (without stamp duty & registration)"><input className="auto" value={formatINR(calc.adminCharges)} readOnly /></Field>
        </Section>

        <Section title="Payment Milestone Dates">
          <div className="grid-2">
            <Field label="Booking Date"><input type="date" value={toDateInput(dates.booking)} onChange={setDate('booking')} /></Field>
            <Field label="Down Payment Date"><input type="date" value={toDateInput(dates.down)} onChange={setDate('down')} /></Field>
            <Field label="Agreement Date"><input type="date" value={toDateInput(dates.agreement)} onChange={setDate('agreement')} /></Field>
            <Field label="Sale Deed Date"><input type="date" value={toDateInput(dates.saleDeed)} onChange={setDate('saleDeed')} /></Field>
          </div>
        </Section>

        <Section title="EMI Details">
          <div className="opt-row">
            <Chip on={useEmi} onClick={() => setUseEmi(!useEmi)}>
              {useEmi ? '✓ EMI details added' : '+ Add EMI details (optional)'}
            </Chip>
          </div>
          {useEmi && (
            <>
              <div className="opt-block">
                <span className="field-label">EMI Options (18, 24 &amp; 35 Months)</span>
                <div className="opt-row">
                  {EMI_MONTH_OPTIONS.map((m) => (
                    <Chip key={m} on={emiMonths === m} onClick={() => { setEmiMonths(emiMonths === m ? null : m); setManualEmi(null); }}>
                      {m} Months
                    </Chip>
                  ))}
                </div>
              </div>
              <div className="opt-block">
                <span className="field-label">Payment Mode</span>
                <div className="opt-row">
                  {PAYMENT_MODES.map((m) => <Chip key={m} on={paymentMode === m} onClick={() => setPaymentMode(m)}>{m}</Chip>)}
                </div>
                {paymentMode === 'Seasonal' && (
                  <small className="muted">Customer pays any amount, any time, as long as the balance clears within the selected tenure.</small>
                )}
              </div>
              <Field label="EMI Date (1 to 20)">
                <select value={emiDate} onChange={(e) => setEmiDate(e.target.value)}>
                  <option value="">Select</option>
                  {Array.from({ length: 20 }, (_, i) => String(i + 1)).map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
              <AutoNumber
                label={emiMonths ? `EMI Amount (Balance ÷ ${emiMonths} months)` : 'EMI Amount'}
                value={emiShown}
                onChange={setManualEmi}
                onReset={manualEmi != null ? () => setManualEmi(null) : undefined}
                resetHint="Reset to auto-calculated"
              />
              <Field label="Alternate No."><input type="tel" value={f.alternateNumber} onChange={set('alternateNumber')} /></Field>
              <Field label="Application (अर्ज)"><textarea rows={2} value={f.application} onChange={set('application')} /></Field>
              <Field label="Subject (विषय)"><textarea rows={2} value={f.subject} onChange={set('subject')} /></Field>
              <Field label="Advance EMI"><input type="number" min="0" step="any" value={f.advanceEmi} onChange={set('advanceEmi')} /></Field>
            </>
          )}
        </Section>

        <Section title="Quotation Date">
          <Field label="Quotation Date">
            <input type="date" value={toDateInput(quotationDate)} onChange={(e) => { const d = fromDateInput(e.target.value); if (d) setQuotationDate(d); }} />
          </Field>
        </Section>

        <div className="grand">
          <div>
            <span>FINAL TOTAL AMOUNT</span>
            <small>Plot + stamp duty + registration + admin charges</small>
          </div>
          <strong>{formatINR(calc.finalTotal)}</strong>
        </div>
      </form>
    </div>
  );
}
