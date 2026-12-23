import { q } from "@/lib/db";
import { portalCtx } from "@/lib/session";
import { addDays, hhmm, isDate, myNow } from "@/lib/util";
import { bookingRows, salesRows } from "../data";

function csv(rows: (string | number)[][]) {
  // Cells starting with = + - @ are prefixed so spreadsheets do not run them as formulas.
  const cell = (v: string | number) => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s) && typeof v === "string") s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export async function GET(request: Request) {
  const ctx = await portalCtx({ minRole: "manager" });
  const sp = new URL(request.url).searchParams;
  const today = myNow().date;
  const from = isDate(sp.get("from")) ? sp.get("from")! : addDays(today, -29);
  const to = isDate(sp.get("to")) ? sp.get("to")! : today;
  const ids = sp.get("all") === "1" ? ctx.outlets.map((o) => o.id) : [ctx.outlet.id];
  const kind = ["bookings", "customers", "invoices"].includes(sp.get("kind") ?? "") ? sp.get("kind")! : "sales";
  let body: string;
  if (kind === "customers") {
    const rows = await q<any>("SELECT name, phone, email, notes, marketing_ok, last_visit_at, created_at FROM customers WHERE business_id = $1 ORDER BY name LIMIT 20000", [ctx.business.id]);
    body = csv([["Name", "Phone", "Email", "Notes", "Accepts offers", "Last visit", "Added"], ...rows.map((r) => [r.name, r.phone ? `+${r.phone}` : "", r.email, r.notes, r.marketing_ok ? "Yes" : "No", r.last_visit_at ? new Date(r.last_visit_at).toISOString().slice(0, 10) : "", new Date(r.created_at).toISOString().slice(0, 10)])]);
  } else if (kind === "invoices") {
    const rows = await q<any>("SELECT number, date, bill_to, email, total_cents, paid_cents FROM invoices WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 ORDER BY date, number LIMIT 20000", [ids, from, to]);
    body = csv([["Number", "Date", "Billed to", "Email", "Total (RM)", "Paid (RM)"], ...rows.map((r) => [r.number, r.date, r.bill_to, r.email, (r.total_cents / 100).toFixed(2), (r.paid_cents / 100).toFixed(2)])]);
  } else if (kind === "sales") {
    body = csv([["Date", "Outlet", "Type", "Reference", "Customer", "Method", "Online", "Amount (RM)", "Status"], ...(await salesRows(ids, from, to)).map((r) => [r.date, r.outlet, r.purpose, r.reference, r.customer, r.method, r.online ? "Yes" : "No", (r.amount_cents / 100).toFixed(2), r.status])]);
  } else {
    body = csv([["Date", "Start", "End", "Outlet", "Code", "Service", "Where", "Customer", "Phone", "Source", "Status", "Price (RM)", "Paid (RM)"], ...(await bookingRows(ids, from, to)).map((r) => [r.date, hhmm(r.start_min), hhmm(r.end_min), r.outlet, r.code, r.service_name, r.resource, r.customer, r.phone, r.source, r.status, (r.price_cents / 100).toFixed(2), (r.paid_cents / 100).toFixed(2)])]);
  }
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bookitlah-${kind}-${from}-to-${to}.csv"` } });
}
