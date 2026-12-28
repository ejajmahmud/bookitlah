import { nextNumber } from "@/lib/booking";
import { q, q1, tx } from "@/lib/db";
import { GroupEventError, kindLabel, loadEvent, payGroupEvent } from "@/lib/groupevents";
import { fmtDate, fmtTime, myNow, rm } from "@/lib/util";

/**
 * Demo POS connection. It shows how a booking reaches the POS and how a payment taken in the POS comes
 * back, using a simulated till inside BookItLah. No outside POS is called. Zylax HQ switches it on per venue.
 */
export const POS_TENDERS = [
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "duitnow_qr", label: "DuitNow QR" },
] as const;

const TENDER_LABEL: Record<string, string> = { cash: "Cash", card: "Card", duitnow_qr: "DuitNow QR", bank_transfer: "Bank transfer" };

export class PosSyncError extends Error {}

export function itemCode(name: string, index: number) {
  const letters = name.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase().slice(0, 4) || "ITEM";
  return `${letters}-${String(index + 1).padStart(2, "0")}`;
}

export async function posConnection(businessId: string) {
  return q1<any>("SELECT * FROM pos_connections WHERE business_id = $1", [businessId]);
}

/** Item codes for every service of the business: the saved match, or a suggested code. */
export async function posItems(businessId: string, saved: Record<string, string> = {}) {
  const services = await q<any>("SELECT s.id, s.name, o.name AS outlet FROM services s JOIN outlets o ON o.id = s.outlet_id WHERE o.business_id = $1 ORDER BY o.name, s.sort, s.name", [businessId]);
  return services.map((s, i) => ({ id: s.id as string, name: s.name as string, outlet: s.outlet as string, code: saved?.[s.id] || itemCode(s.name, i) }));
}

/**
 * Bring the POS side up to date. Safe to run any number of times: a booking or a counter sale has at most
 * one POS order, so a retry never creates a second sale. While the POS is offline, new records wait in a queue.
 */
export async function syncPos(businessId: string) {
  const conn = await posConnection(businessId);
  if (!conn || conn.status !== "connected" || conn.paused) return conn;
  const since = myNow(new Date(conn.connected_at)).date;
  await q(
    `INSERT INTO pos_orders (business_id, outlet_id, booking_id, ref, title, amount_cents, date)
     SELECT b.business_id, b.outlet_id, b.id, b.code, b.service_name, b.price_cents, b.date FROM bookings b
     WHERE b.business_id = $1 AND b.date >= $2 AND b.status IN ('confirmed','checked_in','completed') AND b.price_cents > 0 AND b.event_id IS NULL
     ON CONFLICT (booking_id) DO NOTHING`,
    [businessId, since]
  );
  // A group event is one order for what is due on it, not one order per session.
  await q(
    `INSERT INTO pos_orders (business_id, outlet_id, event_id, ref, title, date)
     SELECT e.business_id, e.outlet_id, e.id, e.code, e.title, $2 FROM group_events e
     WHERE e.business_id = $1 AND e.status = 'confirmed' AND EXISTS (SELECT 1 FROM bookings b WHERE b.event_id = e.id AND b.date >= $2)
     ON CONFLICT (event_id) DO NOTHING`,
    [businessId, since]
  );
  // Money recorded on an invoice in BookItLah, a deposit for an event included, arrives as a paid line.
  await q(
    `INSERT INTO pos_orders (business_id, outlet_id, payment_id, ref, title, detail, amount_cents, date)
     SELECT p.business_id, p.outlet_id, p.id, i.number, COALESCE((SELECT 'Event ' || e.code || ': ' || e.title FROM group_events e WHERE e.invoice_id = i.id), 'Invoice payment'), COALESCE(NULLIF(i.bill_to, ''), 'Customer'), p.amount_cents, p.date
     FROM payments p JOIN invoices i ON i.id = p.invoice_id
     WHERE p.business_id = $1 AND p.purpose = 'invoice' AND p.status = 'paid' AND p.created_at >= $2
     ON CONFLICT (payment_id) DO NOTHING`,
    [businessId, conn.connected_at]
  );
  await q(
    `INSERT INTO pos_orders (business_id, outlet_id, order_id, ref, title, detail, amount_cents, date)
     SELECT o.business_id, o.outlet_id, o.id, o.code, 'Counter sale', 'Sold in BookItLah', o.total_cents, o.date FROM orders o
     WHERE o.business_id = $1 AND o.booking_id IS NULL AND o.status = 'paid' AND o.total_cents > 0 AND o.created_at >= $2
     ON CONFLICT (order_id) DO NOTHING`,
    [businessId, conn.connected_at]
  );
  if (conn.offline) return conn;

  const items = Object.fromEntries((await posItems(businessId, conn.items)).map((i) => [i.id, i.code]));
  const rows = await q<any>(
    `SELECT p.*, b.status AS b_status, b.service_id, b.service_name, b.date AS b_date, b.start_min, b.end_min, b.pax, b.price_cents, b.paid_cents,
            r.name AS resource, c.name AS customer, o.method AS o_method, pm.method AS pm_method,
            (SELECT pay.online FROM payments pay WHERE pay.booking_id = b.id AND pay.status = 'paid' ORDER BY pay.paid_at DESC LIMIT 1) AS pay_online,
            (SELECT pay.method FROM payments pay WHERE pay.booking_id = b.id AND pay.status = 'paid' ORDER BY pay.paid_at DESC LIMIT 1) AS pay_method
     FROM pos_orders p
     LEFT JOIN bookings b ON b.id = p.booking_id
     LEFT JOIN resources r ON r.id = b.resource_id
     LEFT JOIN customers c ON c.id = b.customer_id
     LEFT JOIN orders o ON o.id = p.order_id
     LEFT JOIN payments pm ON pm.id = p.payment_id
     WHERE p.business_id = $1 AND p.state IN ('queued','open') ORDER BY p.created_at`,
    [businessId]
  );
  for (const p of rows) {
    let state: string = p.state;
    let tender = "";
    let title = p.title;
    let detail = p.detail;
    let amount = p.amount_cents;
    let date = p.date;
    let code = p.item_code;
    if (p.booking_id) {
      title = p.service_name;
      detail = [p.resource, `${fmtTime(p.start_min)} to ${fmtTime(p.end_min)}`, p.pax > 1 ? `${p.pax} people` : "", p.customer].filter(Boolean).join(" · ");
      amount = p.price_cents;
      date = p.b_date;
      code = items[p.service_id] ?? code;
      if (["cancelled", "no_show", "expired"].includes(p.b_status)) state = "void";
      else if (p.paid_cents >= p.price_cents) {
        state = "paid";
        tender = p.pay_online ? conn.online_tender : TENDER_LABEL[p.pay_method] ?? "Paid in BookItLah";
      } else state = "open";
    } else if (p.event_id) {
      const ev = await loadEvent(p.event_id, businessId);
      if (!ev || ev.money.state === "cancelled") state = "void";
      else {
        const m = ev.money;
        title = `${kindLabel(ev.event.kind)}: ${ev.event.title}`;
        const first = ev.sessions[0];
        detail = [`${ev.sessions.length} session${ev.sessions.length === 1 ? "" : "s"}${first ? ` from ${fmtDate(first.date)}` : ""}`, `${ev.event.pax} people`, ev.event.customer_name, `Total ${rm(m.totalCents)}, paid ${rm(m.paidCents)}`].filter(Boolean).join(" · ");
        amount = m.dueNowCents;
        code = m.depositDueCents > 0 ? "DEPOSIT" : "BALANCE";
        // Fully paid: the money is already in the POS as its own paid lines, so the order just closes.
        state = m.balanceCents <= 0 ? "settled" : "open";
      }
    } else if (p.payment_id) {
      state = "paid";
      tender = TENDER_LABEL[p.pm_method] ?? p.pm_method;
    } else {
      state = "paid";
      tender = TENDER_LABEL[p.o_method] ?? p.o_method;
    }
    const posNo = p.pos_no || `T${String(await nextNumber({ query: q } as any, `pos:${businessId}`)).padStart(5, "0")}`;
    await q(
      `UPDATE pos_orders SET state = $2, tender = $3, title = $4, detail = $5, amount_cents = $6, date = $7, item_code = $8, pos_no = $9,
              synced_at = COALESCE(synced_at, now()), paid_at = CASE WHEN $2 = 'paid' THEN COALESCE(paid_at, now()) ELSE paid_at END WHERE id = $1`,
      [p.id, state, tender, title, detail, amount, date, code, posNo]
    );
  }
  await q("UPDATE pos_connections SET last_sync_at = now() WHERE business_id = $1", [businessId]);
  return conn;
}

/** Staff take payment on the POS screen. The POS reports it back and the booking is marked paid here. */
export async function posTakePayment(businessId: string, posOrderId: string, tender: string) {
  if (!POS_TENDERS.some((t) => t.key === tender)) throw new PosSyncError("Choose how the customer paid.");
  const head = await q1<any>("SELECT * FROM pos_orders WHERE id = $1 AND business_id = $2", [posOrderId, businessId]);
  if (head?.event_id) {
    if (head.state !== "open") throw new PosSyncError("That order is not waiting for payment.");
    try {
      // The amount on the POS order is what was due when it was shown. If that has changed, nothing is taken.
      const done = await payGroupEvent(head.event_id, businessId, { method: tender, expectDueCents: head.amount_cents });
      await syncPos(businessId);
      return { ref: head.ref as string, paidCents: done.paidNowCents };
    } catch (e) {
      if (e instanceof GroupEventError) throw new PosSyncError(e.message);
      throw e;
    }
  }
  return tx(async (db) => {
    const p = (await db.query<any>("SELECT * FROM pos_orders WHERE id = $1 AND business_id = $2 FOR UPDATE", [posOrderId, businessId]))[0];
    if (!p || p.state !== "open") throw new PosSyncError("That order is not waiting for payment.");
    let paid = 0;
    if (p.booking_id) {
      const b = (await db.query<any>("SELECT * FROM bookings WHERE id = $1 FOR UPDATE", [p.booking_id]))[0];
      if (!b || !["confirmed", "checked_in", "completed"].includes(b.status)) throw new PosSyncError("That booking was cancelled. Refresh the screen.");
      paid = Math.max(0, b.price_cents - b.paid_cents);
      if (paid > 0) {
        await db.query(
          "INSERT INTO payments (business_id, outlet_id, booking_id, purpose, provider, method, amount_cents, online, status, date, paid_at) VALUES ($1,$2,$3,'counter','pos',$4,$5,false,'paid',$6,now())",
          [b.business_id, b.outlet_id, b.id, tender, paid, myNow().date]
        );
        await db.query("UPDATE bookings SET paid_cents = price_cents, status = CASE WHEN status = 'confirmed' THEN 'checked_in' ELSE status END, checked_in_at = COALESCE(checked_in_at, now()) WHERE id = $1", [b.id]);
      }
    }
    await db.query("UPDATE pos_orders SET state = 'paid', tender = $2, paid_at = now() WHERE id = $1", [p.id, TENDER_LABEL[tender]]);
    return { ref: p.ref as string, paidCents: paid };
  });
}

/** What the POS holds for one day, for the till screen and the closing page. */
export async function posDay(businessId: string, date: string, onlineTender: string) {
  const rows = await q<any>("SELECT * FROM pos_orders WHERE business_id = $1 AND (date = $2 OR state = 'queued') ORDER BY created_at DESC", [businessId, date]);
  const paid = rows.filter((r) => r.state === "paid" && r.date === date);
  const tenders = new Map<string, { cents: number; count: number }>();
  for (const r of paid) {
    const t = tenders.get(r.tender) ?? { cents: 0, count: 0 };
    t.cents += r.amount_cents;
    t.count += 1;
    tenders.set(r.tender, t);
  }
  const drawer = paid.filter((r) => r.tender === "Cash").reduce((s, r) => s + r.amount_cents, 0);
  return {
    queued: rows.filter((r) => r.state === "queued"),
    open: rows.filter((r) => r.state === "open" && (r.date === date || r.event_id)),
    paid,
    voided: rows.filter((r) => r.state === "void" && r.date === date),
    tenders: [...tenders.entries()].map(([label, v]) => ({ label, ...v, outsideDrawer: label === onlineTender })),
    totalCents: paid.reduce((s, r) => s + r.amount_cents, 0),
    drawerCents: drawer,
  };
}
