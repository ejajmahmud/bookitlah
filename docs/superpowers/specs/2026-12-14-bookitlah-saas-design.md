# BookItLah - Production SaaS Design Document

**Date:** 2026-12-14  
**Project:** BookItLah (`E:\Projects\Bookitlah`)  
**Status:** Draft - Awaiting Approval

---

## 1. Intent & Why
BookItLah currently exists as a 1,765-line single-file clickable demo (`index.html`) for Zylax Technologies, showcasing bookings, POS, staff/payroll, WhatsApp booking, and Zylax HQ for Malaysian sports venues, barbershops, gaming centres, and salons.

The goal is to turn this prototype into a **complete, secure, responsive multi-tenant production SaaS** with real persistence, real Malaysian payment/messaging/tax integrations, and **production-grade UI sourced from Envato / Figma** (strictly avoiding generic "AI slop" UI).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Multi-tenant SaaS:** Complete isolation between businesses (tenants) with role-based access control (Customer, Staff/Cashier, Owner, Zylax HQ Super-Admin).
- **Responsive across devices:** Seamless experience on mobile (customer booking), tablet (counter POS), and desktop (owner analytics & Zylax HQ).
- **Real Malaysian integrations:** DuitNow QR / FPX payments, WhatsApp Business API (customer booking + "Boss on WhatsApp"), LHDN MyInvois e-invoicing, Google Maps & Google Calendar sync.
- **Vetted UI & Assets:** Source real templates, components, and visual assets from Envato and Figma via the built-in browser before building UI.

### Non-Goals (for initial production build)
- Native iOS/Android app store binaries (responsive web + PWA first).
- Custom hardware drivers for thermal printers/cash drawers beyond standard browser/ESC-POS print bridges.

### Anti-Goals
- **No "AI slop" UI:** Do not invent generic, unpolished layouts from scratch when vetted Envato/Figma templates and assets can be used.
- **No client-side trust:** Never rely on frontend-only checks for tenant isolation, pricing, slot availability, or permissions.

---

## 3. Approaches Considered

1. **Next.js (App Router) + Supabase (PostgreSQL + Auth + Storage) - CHOSEN**
   - *Pros:* Built-in PostgreSQL Row-Level Security (RLS) for strict multi-tenancy, realtime subscriptions for live court/chair availability, integrated Auth (OTP/email/MFA) and object storage, fast full-stack TypeScript delivery, easy integration with Envato React/Next.js templates.
   - *Cons:* Coupled to Supabase's managed services (though standard Postgres underneath).
2. **Next.js Frontend + Dedicated NestJS/Go API + PostgreSQL + Redis**
   - *Pros:* Maximum control over background workers and custom APIs.
   - *Cons:* Significantly more infrastructure, boilerplate, and DevOps overhead.
3. **Next.js + Drizzle + Clerk + Neon Postgres**
   - *Pros:* Good org-based RBAC ergonomics.
   - *Cons:* Per-MAU pricing scales poorly for a consumer-facing marketplace + SaaS hybrid.

---

## 4. Architecture & Core Modules

### Tech Stack
- **Frontend:** Next.js (App Router, TypeScript), responsive UI built from **Envato / Figma** templates & assets.
- **Backend & DB:** Supabase (PostgreSQL with RLS, Auth, Storage, Realtime).
- **Background Jobs:** Queue/cron workers (e.g., Inngest / Trigger.dev) for booking reminders, smart waitlist auto-offers, quiet-hour slot filler blasts, and LHDN MyInvois retries.
- **Localization:** English, Bahasa Melayu, Chinese (`en`, `ms`, `zh`).

### Core Modules
1. **Customer Marketplace & Booking:** Area/category search, live slot availability, smart pricing (peak/off-peak), add-ons, DuitNow/FPX deposit checkout, reviews, and packages/memberships.
2. **Business Owner Portal & Counter POS:** Tablet/desktop-friendly POS, walk-in + online unified calendar, atomic slot locking (no double-bookings), staff commissions & payroll, inventory with low-stock alerts, CSV/PDF reports, and AI assistant grounded in tenant data.
3. **WhatsApp Automation:** Meta Cloud API / BSP webhooks for customer booking + DuitNow deposit links, win-back nudges, and "Boss on WhatsApp" owner commands.
4. **LHDN MyInvois & Compliance:** TIN/BRN validation, e-invoice submission, QR generation, and immutable per-tenant security/audit logs.
5. **Zylax HQ Dashboard:** SaaS subscription billing (trial, active, past due, suspended), tenant health scoring, and usage metering.

---

## 5. Design & Asset Sourcing Plan
1. Use the **built-in browser** (with user-assisted login) to browse **Envato** and **Figma** for:
   - A responsive SaaS/Dashboard & Marketplace template (Next.js/React/Tailwind or Figma design system).
   - High-quality visual assets/icons/illustrations for sports venues, barbershops, gaming centres, and salons.
2. Download/export the selected assets and adapt them cleanly into the Next.js codebase.

---

## 6. Next Steps (After Approval)
1. Approve this design document.
2. Invoke `writing-plans` to create the step-by-step implementation plan (starting with Envato/Figma asset sourcing via the built-in browser, then Supabase schema/RLS, auth, and core modules).
