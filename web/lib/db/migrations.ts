// Money is stored in sen (integer). Dates are 'YYYY-MM-DD' text in Malaysia time. Times of day are minutes from midnight.
const ID = "TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text";
const TS = "TIMESTAMPTZ NOT NULL DEFAULT now()";

export const MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: "001_core",
    sql: `
CREATE TABLE users (
  id ${ID},
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  email_verified_at TIMESTAMPTZ,
  is_hq BOOLEAN NOT NULL DEFAULT false,
  locale TEXT NOT NULL DEFAULT 'en',
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at ${TS}
);
CREATE TABLE auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at ${TS}
);
CREATE TABLE businesses (
  id ${ID},
  name TEXT NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  plan TEXT NOT NULL DEFAULT 'pro',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  status TEXT NOT NULL DEFAULT 'trial',
  trial_ends_at TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  extra_outlets INT NOT NULL DEFAULT 0,
  custom_price_cents INT,
  wa_owner_phone TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE TABLE outlets (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'sports',
  area TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  phone TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  cover_image TEXT NOT NULL DEFAULT '',
  open_hours JSONB NOT NULL DEFAULT '{}',
  slot_minutes INT NOT NULL DEFAULT 60,
  deposit_type TEXT NOT NULL DEFAULT 'percent',
  deposit_value INT NOT NULL DEFAULT 50,
  cancel_hours INT NOT NULL DEFAULT 12,
  hitpay_key_enc TEXT,
  hitpay_salt_enc TEXT,
  gateway_active BOOLEAN NOT NULL DEFAULT false,
  published BOOLEAN NOT NULL DEFAULT false,
  google_review_url TEXT NOT NULL DEFAULT '',
  ics_token TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  created_at ${TS}
);
CREATE INDEX outlets_business ON outlets(business_id);
CREATE TABLE members (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  outlet_id TEXT REFERENCES outlets(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'staff',
  commission_pct INT NOT NULL DEFAULT 0,
  base_salary_cents INT NOT NULL DEFAULT 0,
  bookable BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at ${TS}
);
CREATE INDEX members_business ON members(business_id);
CREATE INDEX members_user ON members(user_id);
CREATE TABLE resources (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'court',
  capacity INT NOT NULL DEFAULT 1,
  sort INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX resources_outlet ON resources(outlet_id);
CREATE TABLE services (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_min INT NOT NULL DEFAULT 60,
  price_cents INT NOT NULL DEFAULT 0,
  resource_kind TEXT NOT NULL DEFAULT '',
  sort INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX services_outlet ON services(outlet_id);
CREATE TABLE addons (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_cents INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE price_rules (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  days JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  start_min INT NOT NULL,
  end_min INT NOT NULL,
  adjust_pct INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE closures (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  resource_id TEXT REFERENCES resources(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  start_min INT NOT NULL DEFAULT 0,
  end_min INT NOT NULL DEFAULT 1440,
  reason TEXT NOT NULL DEFAULT ''
);
CREATE TABLE customers (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  marketing_ok BOOLEAN NOT NULL DEFAULT true,
  last_visit_at TIMESTAMPTZ,
  last_nudge_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE INDEX customers_business ON customers(business_id);
CREATE INDEX customers_phone ON customers(business_id, phone);
CREATE TABLE bookings (
  id ${ID},
  code TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL REFERENCES resources(id),
  service_id TEXT REFERENCES services(id) ON DELETE SET NULL,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  service_name TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  start_min INT NOT NULL,
  end_min INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  source TEXT NOT NULL DEFAULT 'online',
  price_cents INT NOT NULL DEFAULT 0,
  deposit_cents INT NOT NULL DEFAULT 0,
  paid_cents INT NOT NULL DEFAULT 0,
  addons JSONB NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  qr_token TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  hold_expires_at TIMESTAMPTZ,
  reminder_sent_at TIMESTAMPTZ,
  review_asked_at TIMESTAMPTZ,
  checked_in_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE INDEX bookings_outlet_date ON bookings(outlet_id, date);
CREATE INDEX bookings_customer ON bookings(customer_id);
CREATE TABLE booking_slots (
  resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  slot_min INT NOT NULL,
  booking_id TEXT REFERENCES bookings(id) ON DELETE CASCADE,
  closure_id TEXT REFERENCES closures(id) ON DELETE CASCADE,
  PRIMARY KEY (resource_id, date, slot_min)
);
CREATE TABLE products (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  price_cents INT NOT NULL DEFAULT 0,
  cost_cents INT NOT NULL DEFAULT 0,
  stock INT NOT NULL DEFAULT 0,
  low_stock_at INT NOT NULL DEFAULT 5,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE stock_moves (
  id ${ID},
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  delta INT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE TABLE orders (
  id ${ID},
  code TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
  subtotal_cents INT NOT NULL DEFAULT 0,
  discount_cents INT NOT NULL DEFAULT 0,
  total_cents INT NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'cash',
  status TEXT NOT NULL DEFAULT 'paid',
  date TEXT NOT NULL,
  created_at ${TS}
);
CREATE INDEX orders_outlet_date ON orders(outlet_id, date);
CREATE TABLE order_items (
  id ${ID},
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref_id TEXT,
  name TEXT NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  unit_cents INT NOT NULL DEFAULT 0,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL
);
CREATE TABLE payments (
  id ${ID},
  business_id TEXT REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT REFERENCES outlets(id) ON DELETE CASCADE,
  booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  sub_invoice_id TEXT,
  purpose TEXT NOT NULL DEFAULT 'booking',
  provider TEXT NOT NULL DEFAULT 'hitpay',
  provider_ref TEXT NOT NULL DEFAULT '',
  provider_payment_id TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT '',
  amount_cents INT NOT NULL,
  online BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pending',
  checkout_url TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE INDEX payments_ref ON payments(provider_ref);
CREATE INDEX payments_outlet_date ON payments(outlet_id, date);
CREATE TABLE commissions (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  base_cents INT NOT NULL,
  fee_cents INT NOT NULL,
  sub_invoice_id TEXT,
  created_at ${TS}
);
CREATE INDEX commissions_outlet_month ON commissions(outlet_id, month);
CREATE TABLE invoices (
  id ${ID},
  number TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  bill_to TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  lines JSONB NOT NULL DEFAULT '[]',
  total_cents INT NOT NULL DEFAULT 0,
  paid_cents INT NOT NULL DEFAULT 0,
  emailed_at TIMESTAMPTZ,
  date TEXT NOT NULL,
  created_at ${TS}
);
CREATE TABLE passes (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'package',
  credits INT NOT NULL DEFAULT 10,
  price_cents INT NOT NULL DEFAULT 0,
  valid_days INT NOT NULL DEFAULT 90,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE customer_passes (
  id ${ID},
  pass_id TEXT NOT NULL REFERENCES passes(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  credits_left INT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at ${TS}
);
CREATE TABLE waitlist (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  service_id TEXT REFERENCES services(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  start_min INT NOT NULL DEFAULT 0,
  end_min INT NOT NULL DEFAULT 1440,
  status TEXT NOT NULL DEFAULT 'waiting',
  offered_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE TABLE reviews (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  booking_id TEXT UNIQUE REFERENCES bookings(id) ON DELETE SET NULL,
  name TEXT NOT NULL DEFAULT '',
  rating INT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE TABLE messages (
  id ${ID},
  business_id TEXT REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT REFERENCES outlets(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'out',
  recipient TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  error TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE INDEX messages_business ON messages(business_id, created_at);
CREATE TABLE wa_sessions (
  phone TEXT PRIMARY KEY,
  state JSONB NOT NULL DEFAULT '{}',
  updated_at ${TS}
);
CREATE TABLE api_keys (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  last_used_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE TABLE webhook_endpoints (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at ${TS}
);
CREATE TABLE webhook_deliveries (
  id ${ID},
  endpoint_id TEXT NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  payload JSONB NOT NULL,
  status INT NOT NULL DEFAULT 0,
  attempts INT NOT NULL DEFAULT 0,
  next_try_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at ${TS}
);
CREATE TABLE sub_invoices (
  id ${ID},
  number TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  plan TEXT NOT NULL,
  plan_cents INT NOT NULL DEFAULT 0,
  commission_cents INT NOT NULL DEFAULT 0,
  total_cents INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'due',
  checkout_url TEXT NOT NULL DEFAULT '',
  due_date TEXT NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE TABLE payroll_runs (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  lines JSONB NOT NULL DEFAULT '[]',
  total_cents INT NOT NULL DEFAULT 0,
  created_at ${TS},
  UNIQUE (business_id, month)
);
CREATE TABLE audit_log (
  id ${ID},
  business_id TEXT REFERENCES businesses(id) ON DELETE CASCADE,
  user_id TEXT,
  actor TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE INDEX audit_business ON audit_log(business_id, created_at);
CREATE TABLE leads (
  id ${ID},
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  business TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE TABLE rate_hits (
  key TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rate_hits_key ON rate_hits(key, at);
CREATE TABLE counters (
  key TEXT PRIMARY KEY,
  value INT NOT NULL DEFAULT 0
);
`,
  },
  {
    id: "002_hq_admins",
    sql: `
INSERT INTO users (email, name, is_hq, email_verified_at) VALUES
  ('support@zylax.com.my', 'Zylax Support', true, now()),
  ('dr@zylax.com.my', 'Dr', true, now()),
  ('haffiz@zylax.com.my', 'Haffiz', true, now())
ON CONFLICT (email) DO UPDATE SET is_hq = true
`,
  },
  {
    id: "003_launch_offer",
    sql: `
ALTER TABLE businesses ADD COLUMN launch_ends_at TIMESTAMPTZ;
ALTER TABLE businesses ADD COLUMN launch_group TEXT;
ALTER TABLE businesses ADD COLUMN next_plan TEXT NOT NULL DEFAULT 'starter';
ALTER TABLE businesses ADD COLUMN launch_notice INT NOT NULL DEFAULT 0;
ALTER TABLE businesses ADD COLUMN launch_warned_at TIMESTAMPTZ;
CREATE TABLE agreements (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id TEXT,
  signer_name TEXT NOT NULL,
  signer_email TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL,
  body TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  signed_at ${TS}
);
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
)
`,
  },
  {
    id: "004_launch_pro",
    sql: `
ALTER TABLE businesses ALTER COLUMN next_plan SET DEFAULT 'pro';
UPDATE businesses SET next_plan = 'pro' WHERE plan = 'launch'
`,
  },
  {
    id: "005_saas_hardening",
    sql: `
ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMPTZ;
ALTER TABLE outlets ADD COLUMN notify_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE bookings ADD COLUMN moved_count INT NOT NULL DEFAULT 0;
CREATE TABLE files (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  bytes BYTEA NOT NULL,
  size INT NOT NULL,
  created_at ${TS}
);
CREATE TABLE error_log (
  id ${ID},
  path TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  digest TEXT NOT NULL DEFAULT '',
  created_at ${TS}
)
`,
  },
  {
    id: "006_promos_series_notifications_closings",
    sql: `
CREATE TABLE promo_codes (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'percent',
  value INT NOT NULL,
  max_uses INT,
  used INT NOT NULL DEFAULT 0,
  starts_on TEXT,
  ends_on TEXT,
  min_cents INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at ${TS},
  UNIQUE (outlet_id, code)
);
ALTER TABLE bookings ADD COLUMN promo_code TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN discount_cents INT NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN series_id TEXT;
CREATE INDEX bookings_series ON bookings(series_id);
CREATE TABLE notifications (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT REFERENCES outlets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  href TEXT NOT NULL DEFAULT '',
  read_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE INDEX notifications_business ON notifications(business_id, created_at);
CREATE TABLE cash_closings (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  expected_cents INT NOT NULL DEFAULT 0,
  counted_cents INT NOT NULL DEFAULT 0,
  float_cents INT NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at ${TS},
  UNIQUE (outlet_id, date)
)
`,
  },
  {
    id: "007_pending_plan",
    sql: `
ALTER TABLE businesses ADD COLUMN pending_plan TEXT;
ALTER TABLE businesses ADD COLUMN pending_cycle TEXT
`,
  },
  {
    id: "008_invoicing",
    sql: `
ALTER TABLE invoices ADD COLUMN kind TEXT NOT NULL DEFAULT 'receipt';
ALTER TABLE invoices ADD COLUMN status TEXT NOT NULL DEFAULT 'paid';
ALTER TABLE invoices ADD COLUMN due_date TEXT;
ALTER TABLE invoices ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN bill_address TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN discount_cents INT NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN voided_at TIMESTAMPTZ;
ALTER TABLE invoices ADD COLUMN ref_invoice_id TEXT;
UPDATE invoices SET status = CASE WHEN paid_cents >= total_cents THEN 'paid' WHEN paid_cents > 0 THEN 'part_paid' ELSE 'unpaid' END;
ALTER TABLE payments ADD COLUMN invoice_id TEXT;
ALTER TABLE businesses ADD COLUMN legal_name TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN reg_no TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN tax_no TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN invoice_address TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN invoice_footer TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN invoice_terms_days INT NOT NULL DEFAULT 14
`,
  },
  {
    id: "009_action_plan",
    sql: `
ALTER TABLE businesses ADD COLUMN min_term_until TIMESTAMPTZ;
CREATE TABLE commission_credits (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  cents INT NOT NULL,
  sub_invoice_id TEXT,
  created_at ${TS}
);
CREATE INDEX commission_credits_open ON commission_credits(business_id) WHERE sub_invoice_id IS NULL;
`,
  },
  {
    id: "010_per_person_weekend_gallery",
    sql: `
ALTER TABLE services ADD COLUMN per_person BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE services ADD COLUMN min_pax INT NOT NULL DEFAULT 1;
ALTER TABLE services ADD COLUMN max_pax INT NOT NULL DEFAULT 1;
ALTER TABLE services ADD COLUMN weekend_price_cents INT;
ALTER TABLE services ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN pax INT NOT NULL DEFAULT 1;
ALTER TABLE outlets ADD COLUMN gallery JSONB NOT NULL DEFAULT '[]';
`,
  },
  {
    id: "011_counter_qr",
    sql: `
ALTER TABLE outlets ADD COLUMN duitnow_qr TEXT NOT NULL DEFAULT '';
`,
  },
  {
    id: "012_walkin_online_integrations",
    sql: `
ALTER TABLE resources ADD COLUMN online BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE walkin_windows (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  resource_id TEXT REFERENCES resources(id) ON DELETE CASCADE,
  days JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  start_min INT NOT NULL,
  end_min INT NOT NULL,
  created_at ${TS}
);
CREATE INDEX walkin_windows_outlet ON walkin_windows(outlet_id);
CREATE TABLE integration_requests (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  pos_name TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE INDEX integration_requests_business ON integration_requests(business_id)
`,
  },
  {
    id: "013_pos_demo",
    sql: `
CREATE TABLE pos_connections (
  business_id TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  demo BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'ready',
  paused BOOLEAN NOT NULL DEFAULT false,
  offline BOOLEAN NOT NULL DEFAULT false,
  store_code TEXT NOT NULL DEFAULT '',
  online_tender TEXT NOT NULL DEFAULT 'BookItLah Online',
  items JSONB NOT NULL DEFAULT '{}',
  connected_at TIMESTAMPTZ,
  last_sync_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE TABLE pos_orders (
  id ${ID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  booking_id TEXT UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  order_id TEXT UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  ref TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  item_code TEXT NOT NULL DEFAULT '',
  amount_cents INT NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'queued',
  tender TEXT NOT NULL DEFAULT '',
  pos_no TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  synced_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE INDEX pos_orders_business ON pos_orders(business_id, date)
`,
  },
  {
    id: "014_group_events",
    sql: `
CREATE TABLE group_events (
  id ${ID},
  code TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'corporate',
  title TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  pax INT NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  extras JSONB NOT NULL DEFAULT '[]',
  deposit_type TEXT NOT NULL DEFAULT 'none',
  deposit_value INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'confirmed',
  invoice_id TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  by_name TEXT NOT NULL DEFAULT '',
  cancelled_at TIMESTAMPTZ,
  created_at ${TS}
);
CREATE INDEX group_events_outlet ON group_events(outlet_id, created_at);
ALTER TABLE bookings ADD COLUMN event_id TEXT REFERENCES group_events(id) ON DELETE SET NULL;
CREATE INDEX bookings_event ON bookings(event_id);
ALTER TABLE pos_orders ADD COLUMN event_id TEXT UNIQUE REFERENCES group_events(id) ON DELETE CASCADE;
ALTER TABLE pos_orders ADD COLUMN payment_id TEXT UNIQUE REFERENCES payments(id) ON DELETE CASCADE
`,
  },
  {
    id: "015_event_plan",
    sql: `
ALTER TABLE group_events ADD COLUMN plan JSONB NOT NULL DEFAULT '[]'
`,
  },
  {
    id: "016_industries_rentals",
    sql: `
ALTER TABLE outlets ADD COLUMN industry TEXT NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN kind TEXT NOT NULL DEFAULT 'session';
CREATE TABLE rental_items (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  code TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  colour TEXT NOT NULL DEFAULT '',
  fee_cents INT NOT NULL DEFAULT 0,
  deposit_cents INT NOT NULL DEFAULT 0,
  days INT NOT NULL DEFAULT 3,
  image TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at ${TS}
);
CREATE INDEX rental_items_outlet ON rental_items(outlet_id);
CREATE TABLE rentals (
  id ${ID},
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES rental_items(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
  collect_date TEXT NOT NULL,
  return_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved',
  fee_cents INT NOT NULL DEFAULT 0,
  deposit_cents INT NOT NULL DEFAULT 0,
  deposit_status TEXT NOT NULL DEFAULT 'none',
  collected_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '',
  created_at ${TS}
);
CREATE INDEX rentals_item ON rentals(item_id, collect_date);
CREATE INDEX rentals_outlet ON rentals(outlet_id, collect_date)
`,
  },
  {
    id: "017_plan_orders",
    sql: `
CREATE TABLE plan_orders (
  id ${ID},
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  plan TEXT NOT NULL,
  cycle TEXT NOT NULL DEFAULT 'monthly',
  amount_cents INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  payment_id TEXT,
  business_id TEXT REFERENCES businesses(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  created_at ${TS}
);
ALTER TABLE payments ADD COLUMN plan_order_id TEXT
`,
  },
  {
    id: "018_auto_renew",
    sql: `
ALTER TABLE businesses ADD COLUMN autopay_id TEXT;
ALTER TABLE businesses ADD COLUMN autopay_status TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN autopay_card TEXT NOT NULL DEFAULT '';
ALTER TABLE sub_invoices ADD COLUMN autopay_tried_at TIMESTAMPTZ
`,
  },
];
