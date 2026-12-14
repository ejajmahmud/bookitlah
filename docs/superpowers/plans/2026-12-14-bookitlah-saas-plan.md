# BookItLah Production SaaS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build BookItLah into a complete, secure, responsive multi-tenant SaaS for Malaysian sports venues, barbershops, gaming centres, and salons, using vetted Envato/Figma templates and assets.

**Architecture:** Next.js (App Router, TypeScript) frontend adapted from Envato/Figma templates, backed by Supabase (PostgreSQL with Row-Level Security for multi-tenant isolation, Auth, Storage, Realtime) and background job workers for WhatsApp, waitlist, and LHDN MyInvois.

**Tech Stack:** Next.js (App Router, TypeScript), Tailwind CSS, Supabase (PostgreSQL, Auth, Storage, Realtime), Vitest + Playwright, Inngest/Trigger.dev, Meta WhatsApp Cloud API, DuitNow/FPX Gateway, LHDN MyInvois API.

**Spec:** [2026-12-14-bookitlah-saas-design.md](file:///E:/Projects/Bookitlah/docs/superpowers/specs/2026-12-14-bookitlah-saas-design.md)

## Global Constraints
- **No AI slop UI:** All UI layouts, components, and visual assets must be grounded in vetted Envato/Figma templates sourced via the built-in browser.
- **Strict multi-tenancy:** Every tenant-scoped table in PostgreSQL MUST enforce Row-Level Security (RLS) by `tenant_id`.
- **Atomic slot locking:** Bookings must prevent double-booking at the database level (exclusion constraint / serializable transaction), never in-memory.
- **Localization:** Support `en`, `ms`, and `zh` across customer and owner flows.

## Review Focus
- Concurrent booking race condition: two users (or POS + WhatsApp) booking the same court/chair simultaneously must result in one success and one clean conflict error.
- Cross-tenant data leak: a signed-in user or staff member from Tenant A querying Tenant B's IDs must receive 0 rows / 403.
- Payment webhook replay/spoofing: unverified or duplicate DuitNow/FPX webhooks must be rejected idempotently.
- LHDN MyInvois downtime: failed e-invoice submissions must queue for retry without blocking POS checkout.
- Responsive POS & mobile booking: layouts must work cleanly on 375px mobile, 768px tablet (counter POS), and 1440px desktop (Zylax HQ).

---

### Task 1: Envato & Figma Asset Sourcing (Built-in Browser)

**Files:**
- Create: `assets/templates/` (downloaded/exported Envato & Figma assets)
- Create: `docs/superpowers/plans/asset-inventory.md`

- [ ] **Step 1: Launch built-in browser for Envato & Figma**
  Delegate to `browser` subagent to open Envato Elements / ThemeForest and Figma, pausing for user login where needed.
- [ ] **Step 2: Select & download responsive SaaS/Marketplace template + category assets**
  Target: Next.js/React/Tailwind SaaS dashboard + marketplace template, plus high-res venue/barber/gaming/salon imagery and icons.
- [ ] **Step 3: Document selected assets**
  Record template structure, design tokens (colors, typography, spacing), and license/file paths in `docs/superpowers/plans/asset-inventory.md`.

---

### Task 2: Next.js + Supabase Project Scaffolding & Template Integration

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `.env.example`
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/i18n/`
- Create: `tests/smoke.spec.ts`

- [ ] **Step 1: Initialize Next.js App Router + TypeScript + Tailwind**
  Run `npx create-next-app@latest` (or scaffold into repo) with TypeScript, Tailwind, ESLint, and `@supabase/ssr` + `@supabase/supabase-js`.
- [ ] **Step 2: Port Envato/Figma design tokens and base layout shell**
  Configure `tailwind.config.ts` and global CSS with exact tokens from Task 1.
- [ ] **Step 3: Write & run smoke test**
  Run: `npx playwright test tests/smoke.spec.ts` -> Expected: PASS (renders responsive shell at 375px, 768px, 1440px).
- [ ] **Step 4: Commit**

---

### Task 3: Multi-Tenant Database Schema, RLS & Atomic Slot Locking

**Files:**
- Create: `supabase/migrations/0001_initial_schema.sql`
- Create: `supabase/migrations/0002_rls_policies.sql`
- Create: `supabase/migrations/0003_atomic_booking_rpc.sql`
- Test: `tests/db/rls_and_booking.test.ts`

- [ ] **Step 1: Write failing RLS & concurrent booking tests**
  Test that Tenant A cannot read Tenant B's `bookings` or `pos_orders`, and two concurrent `create_booking` calls for the same `resource_id` + overlapping time range produce 1 success and 1 `SLOT_CONFLICT`.
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement schema, RLS policies, and `create_booking` RPC**
  Include `tenants`, `tenant_members`, `resources` (courts/chairs/stations), `bookings` (with `tstzrange` + `EXCLUDE USING gist` or transactional lock), `pos_orders`, `inventory_items`, `staff_commissions`, and `audit_logs`.
- [ ] **Step 4: Run tests to verify pass**
- [ ] **Step 5: Commit**

---

### Task 4: Authentication, RBAC & Security Audit Logging

**Files:**
- Create: `src/lib/auth/rbac.ts`, `src/middleware.ts`
- Create: `src/app/(auth)/login/page.tsx`
- Test: `tests/auth/rbac.test.ts`

- [ ] **Step 1: Write failing RBAC tests**
  Verify `customer`, `staff`, `owner`, and `hq_admin` role guards.
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement Supabase Auth (OTP + Email/MFA) & RBAC middleware**
- [ ] **Step 4: Run tests to verify pass**
- [ ] **Step 5: Commit**

---

### Task 5: Customer Marketplace, Smart Pricing & DuitNow/FPX Checkout

**Files:**
- Create: `src/app/(marketplace)/page.tsx`, `src/app/(marketplace)/[slug]/page.tsx`
- Create: `src/lib/pricing/dynamic.ts`, `src/app/api/webhooks/payment/route.ts`
- Test: `tests/marketplace/pricing_and_webhook.test.ts`

- [ ] **Step 1: Write failing tests for dynamic pricing & webhook signature/idempotency**
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement marketplace search, venue pages, dynamic pricing, and verified payment webhook**
- [ ] **Step 4: Run tests to verify pass**
- [ ] **Step 5: Commit**

---

### Task 6: Owner Portal, Counter POS, Staff/Payroll & Inventory

**Files:**
- Create: `src/app/(portal)/portal/pos/page.tsx`, `src/app/(portal)/portal/staff/page.tsx`, `src/app/(portal)/portal/inventory/page.tsx`
- Create: `src/app/api/ai/assistant/route.ts`
- Test: `tests/portal/pos_and_payroll.test.ts`

- [ ] **Step 1: Write failing tests for POS checkout, commission calculation, and low-stock decrement**
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement responsive Counter POS, staff payroll, inventory alerts, and tenant-scoped AI assistant**
- [ ] **Step 4: Run tests to verify pass**
- [ ] **Step 5: Commit**

---

### Task 7: WhatsApp Business API & Boss on WhatsApp

**Files:**
- Create: `src/app/api/webhooks/whatsapp/route.ts`
- Create: `src/lib/whatsapp/flows.ts`, `src/lib/jobs/waitlist.ts`
- Test: `tests/whatsapp/webhook.test.ts`

- [ ] **Step 1: Write failing tests for WhatsApp booking flow, Boss commands, and waitlist auto-offer**
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement Meta Cloud API webhook handler, template sender, and background waitlist job**
- [ ] **Step 4: Run tests to verify pass**
- [ ] **Step 5: Commit**

---

### Task 8: LHDN MyInvois & Zylax HQ Billing

**Files:**
- Create: `src/lib/lhdn/myinvois.ts`, `src/app/(hq)/hq/page.tsx`
- Test: `tests/lhdn/myinvois.test.ts`

- [ ] **Step 1: Write failing tests for LHDN e-invoice payload validation & retry queue**
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement LHDN MyInvois client + retry worker and Zylax HQ subscription dashboard**
- [ ] **Step 4: Run tests to verify pass**
- [ ] **Step 5: Commit**
