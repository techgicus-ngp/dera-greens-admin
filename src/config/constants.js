import { env } from './env';

// Domain constants. Environment-specific values live in config/env.js.

export const COLLECTIONS = Object.freeze({
  // Dera's own data (names come from .env, default dera_user / quotations_dera)
  users: env.collections.users,
  quotations: env.collections.quotations,
  maps: 'maps',
  gallery: 'gallery', // maps/{mapId}/gallery
});

export const ROLES = Object.freeze({ admin: 'admin', employee: 'employee', guest: 'guest' });

export const SESSION_KEY = 'dera_admin_session_uid';

// ── Plots ────────────────────────────────────────────────────────────────────
export const SQM_TO_SQFT = 10.7639;

export const PLOT_CATEGORIES = ['Residential', 'Commercial', 'Semi-Commercial', 'Corner'];

/** Sales-pipeline order. */
export const PLOT_STATUSES = ['Available', 'Booked', 'Token', 'Part Payment', 'Agreement', 'Sold'];

/** Price is already agreed with a buyer - bulk rate updates must not touch it. */
export const PRICE_LOCKED_STATUSES = new Set(['Token', 'Part Payment', 'Agreement', 'Sold']);

export const FACINGS = [
  'North', 'South', 'East', 'West',
  'North-East', 'North-West', 'South-East', 'South-West',
];

export const STATUS_COLORS = {
  Available: '#2F6B2A',
  Booked: '#F59E0B',
  Token: '#111827',
  'Part Payment': '#10B981',
  Agreement: '#EF4444',
  Sold: '#64748B',
};

export const CATEGORY_COLORS = {
  Residential: '#2f6b2a',
  Commercial: '#8B5CF6',
  'Semi-Commercial': '#06B6D4',
  Corner: '#EC4899',
};

export const CATEGORY_SHORT = {
  Residential: 'R',
  Commercial: 'C',
  'Semi-Commercial': 'SC',
  Corner: 'CR',
};

export const PLOT_SORTS = [
  { value: 'plotNo', label: 'Plot No (1, 2, 3…)' },
  { value: 'area', label: 'Area' },
  { value: 'price', label: 'Price (high → low)' },
  { value: 'status', label: 'Status' },
];

// ── Quotations (same rules and defaults as the Dera app) ─────────────────────
export const QUOTATION_DEFAULTS = Object.freeze({
  bookingAmount: 5000,
  stampDutyPercent: 6,
  legalFees: 5600,
  mutation: 2000,
  agreement: 1500,
  dataEntry: 300,
  societyCharges: 2000,
  downPaymentOption: '30%',
});

/** Fixed booking (token) tiers → days the plot is held. */
export const BOOKING_AMOUNT_TIERS = [
  [5000, 7],
  [11000, 11],
  [21000, 15],
  [50000, 30],
];

export const PAYMENT_MODES = ['Monthly', 'Seasonal'];
export const EMI_MONTH_OPTIONS = [6,12,18, 24, 35];
export const DOWN_PAYMENT_OPTIONS = [
  ['10%', '10% - Down Payment'],
  ['20%', '20% - Down Payment'],
  ['25%', '25% - Down Payment'],
  ['30%', '30% - Down Payment'],
  ['50%', '50% - Down Payment'],
];

/** Registration: 1% up to ₹30 L, flat ₹30,000 above it. */
export const REGISTRATION_CAP_THRESHOLD = 3_000_000;
export const REGISTRATION_CAP_AMOUNT = 30_000;
