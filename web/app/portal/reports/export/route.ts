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
  const kind = sp.get("kind") === "bookings" ? "bookings" : "sales";
  const body =
    kind === "sales"
      ? csv([["Date", "Outlet", "Type", "Reference", "Customer", "Method", "Online", "Amount (RM)", "Status"], ...(await salesRows(ids, from, to)).map((r) => [r.date, r.outlet, r.purpose, r.reference, r.customer, r.method, r.online ? "Yes" : "No", (r.amount_cents / 100).toFixed(2), r.status])])
      : csv([["Date", "Start", "End", "Outlet", "Code", "Service", "Where", "Customer", "Phone", "Source", "Status", "Price (RM)", "Paid (RM)"], ...(await bookingRows(ids, from, to)).map((r) => [r.date, hhmm(r.start_min), hhmm(r.end_min), r.outlet, r.code, r.service_name, r.resource, r.customer, r.phone, r.source, r.status, (r.price_cents / 100).toFixed(2), (r.paid_cents / 100).toFixed(2)])]);
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bookitlah-${kind}-${from}-to-${to}.csv"` } });
}
