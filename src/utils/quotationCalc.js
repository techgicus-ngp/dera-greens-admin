import { REGISTRATION_CAP_AMOUNT, REGISTRATION_CAP_THRESHOLD } from '@/config/constants';
import { parseNum } from './format';

/** Registration: 1% of total up to ₹30 L, flat ₹30,000 above that. */
export const autoRegistration = (total) =>
  total <= REGISTRATION_CAP_THRESHOLD ? total * 0.01 : REGISTRATION_CAP_AMOUNT;

const clamp0 = (x) => Math.max(0, x);

/**
 * Same maths as the Dera Greens app.
 *
 * total        = size × rate                (or `totalOverride` when edited by hand)
 * down         = total × down% − booking    (or `manualDownPayment`)
 * loan         = typed by hand, optional (0 when empty)
 * balance      = total − booking − down − loan      (the EMI is worked out on this)
 * stampReg     = stamp duty + registration
 * adminCharges = legal + mutation + agreement + data entry + society
 * adminTotal   = stampReg + adminCharges
 * finalTotal   = total + adminTotal
 */
export function calcQuotation({
  plotSize, rate, booking, loanAmount,
  stampDutyPercent, legalFees, mutation, agreement, dataEntry, societyCharges,
  downPaymentPercent = 20, manualDownPayment = null, totalOverride = null,
}) {
  const size = parseNum(plotSize);
  const book = parseNum(booking);
  const total = totalOverride != null && totalOverride !== '' ? parseNum(totalOverride) : size * parseNum(rate);

  let down;
  if (manualDownPayment != null && manualDownPayment !== '') down = parseNum(manualDownPayment);
  else if (total > 0) down = clamp0(total * (downPaymentPercent / 100) - book);
  else down = 0;

  const loan = clamp0(parseNum(loanAmount));
  const balance = clamp0(total - book - down - loan);

  const stampDuty = (total * parseNum(stampDutyPercent, 6)) / 100;
  const registration = autoRegistration(total);
  const stampReg = stampDuty + registration;
  const adminCharges =
    parseNum(legalFees) + parseNum(mutation) + parseNum(agreement) + parseNum(dataEntry) + parseNum(societyCharges);
  const adminTotal = stampReg + adminCharges;

  return {
    total, down, loan, balance, stampDuty, registration, stampReg, adminCharges, adminTotal,
    finalTotal: total + adminTotal,
  };
}
