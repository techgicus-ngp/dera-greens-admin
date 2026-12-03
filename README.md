# Dera Greens Admin (React)

React + Vite admin app for **Dera Greens**: plot layout dashboard, quotations, employees and gallery. Employees and quotations live in this app's own collections (`dera_user`, `quotations_dera`), so nothing from other projects in the same Firebase project shows up. Maps (`maps`) are shared; limit which ones are listed with `VITE_ALLOWED_MAP_IDS`.

## Quick start

```bash
npm install
cp .env.example .env        # then fill in the Dera Firebase values (see below)
npm run dev                 # http://localhost:5173
npm run build               # production build -> dist/
firebase use --add          # once: pick the Dera Firebase project
npm run deploy              # build + firebase deploy --only hosting
```

### Environment (`.env`)

All configuration is in `.env` (git-ignored); `.env.example` lists every variable.
`src/config/env.js` is the only file that reads `import.meta.env`; if a required Firebase value is missing the app shows a setup screen instead of crashing.

| Variable | Purpose |
|---|---|
| `VITE_FIREBASE_*` | Firebase web-app config of the **Dera** project (same one the Dera Greens app uses) |
| `VITE_APP_NAME`, `VITE_COMPANY_NAME`, `VITE_COMPANY_TAGLINE` | Branding; company name/tagline are printed on the quotation |
| `VITE_COLLECTION_USERS`, `VITE_COLLECTION_QUOTATIONS` | Firestore collections for employees and quotations (default `dera_user`, `quotations_dera`). To share data with another app, set the same names there |
| `VITE_DEFAULT_MAP_ID` | Map opened first on the Layout Dashboard |
| `VITE_ALLOWED_MAP_IDS` | Maps listed in "Select Map" (empty = all maps) |
| `VITE_EMPLOYEE_GROUPS` | Group names on the registration form |
| `VITE_SEED_*` | Optional first-run creation of admin / guest users (off by default) |

Restart the dev server after editing `.env`.

## First run

The `dera_user` collection starts empty. Open the app and the login page offers **Create the first admin** (name, email, password); after that it is the normal sign-in. Other employees register from the app and are approved by an admin.

If login shows **"Firestore refused access…"**, the Firestore security rules do not cover the new collections. Allow `dera_user` and `quotations_dera` (and `maps`, `gallery`) in the Firebase console, or point `VITE_COLLECTION_USERS` / `VITE_COLLECTION_QUOTATIONS` at collections your rules already allow.

## Quotation

The quotation is the same as in the Dera Greens app:

- **Form** (`/quotations/new`, `/quotations/:id/edit`, edit is admin-only): customer, project (Mauza, Khasra No.), plot amount (booking tiers, down payment %, optional loan amount, balance), stamp duty & registration, administrative charges, payment milestone dates, optional EMI details.
- **Final total** = plot amount + stamp duty + registration + admin charges.
- **Preview** (`/quotations/:id`): one A4 sheet. Sections that were skipped leave no gaps. **Share PDF on WhatsApp** shares the PDF file itself (phones: share sheet; desktop: the PDF is downloaded and WhatsApp opens with the message). **Print / Save PDF** uses the browser print dialog.
- Maths lives in `src/utils/quotationCalc.js`; the sheet in `features/quotations/components/QuotationSheet.jsx`; the PDF in `utils/quotationPdf.js` and `utils/shareQuotation.js`.

## Folder structure

```
src/
├─ config/        env.js · firebase.js · constants.js (collections, statuses, quotation defaults)
├─ context/       AuthContext · ToastContext
├─ routes/        AppRoutes (lazy-loaded pages) · guards
├─ services/      authService · quotationService · mapService · galleryService
├─ models/        user · plot · quotation
├─ utils/         format · plot · quotationCalc · quotationPdf · shareQuotation
├─ hooks/         useSubscription · useDebouncedValue · useMediaQuery · usePdfBlob
├─ components/    ui/ · layout/
├─ features/      auth · overview · employees · quotations · plots · gallery
└─ styles/        global.css · plots.css · quotations.css
```

## Security notes

Users are rows in the `dera_user` collection with **plain-text passwords**, checked by the client. Anyone who can read that collection can read every password, and the `VITE_*` values are public in the browser bundle. Moving to Firebase Authentication plus Firestore security rules is the proper fix; it needs a data migration, so it was not done here.
