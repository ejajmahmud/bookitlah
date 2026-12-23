# BookItLah

Bookings, counter sales and staff in one system for sports venues, barbershops, gaming centres and salons in Malaysia.
Built by Zylax Technologies, Kuala Lumpur.

Live at https://www.bookitlah.my

## What is in this repository

- `web/` is the production application (Next.js, PostgreSQL).
- `index.html` is the original clickable demo, kept for reference only. It is not deployed.

## What the application does

- Public marketplace with search, each venue's own booking page, live slots, add-ons, waitlist and reviews, in English, Malay and Chinese
- Slot locking in the database, so a slot cannot be sold twice online or at the counter
- Deposits by DuitNow QR and FPX through each outlet's own HitPay account, QR tickets and check-in
- Counter POS, inventory, customers, invoices by email, reports with CSV export
- Staff accounts with roles, commissions and payroll, peak and off-peak pricing
- WhatsApp bot, reminders and Boss on WhatsApp, AI Assistant, slot filler, win-back, packages and memberships
- Multi-outlet analytics, API keys and signed webhooks
- Promo codes, weekly repeat bookings, customers changing their own booking time, in-app notifications,
  end-of-day cash closing, refund queue, photo upload
- Reports hub with charts and period comparisons; Insights that study each venue's own data; a 7 day forecast
- Invoicing: manual invoices, part payments, credit notes, statements, aged receivables, printable documents
- Share kit: QR posters, captions in three languages and an embeddable availability widget
- Zylax HQ: subscribers, packages, invoices, commission and audited portal access
- Founding venue offer for the first 60 venues (15 per venue type, opened in rounds from Zylax HQ): the Pro package
  for 12 months with no subscription under a one-year agreement accepted on screen, 5% of bookings paid online with
  no cap, full payment online, an early exit fee of RM149 for each month left (HQ can waive it), reminders at 60 and
  30 days, then Pro or Starter
- Packages as published: Starter RM79, Pro RM149, Multi-branch from RM299 a month, 14-day free trial,
  2% commission on online bookings capped at RM100 per outlet each month

## Running it

```
cd web
npm install
npm run dev      # uses an embedded database when DATABASE_URL is not set
npm test         # booking, payment, billing, POS and WhatsApp tests
npm run build
```

Production needs the variables listed in `web/.env.example`. The database schema is created and migrated
automatically when the application starts.

## First sign-in for Zylax HQ

The three HQ accounts are created without a password. Each person opens the sign-in page, chooses
"Forgot password?" and sets their own password from the emailed link.
