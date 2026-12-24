import { CopyButton, Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { atLeast, portalCtx } from "@/lib/session";
import { appUrl } from "@/lib/util";
import { rotateFeedAction, saveGatewayAction, saveOutletAction, uploadCounterQrAction, uploadPhotoAction } from "../biz-actions";

export const metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const o = ctx.outlet;
  const owner = atLeast(ctx, "owner");
  const log = owner ? await q<any>("SELECT * FROM audit_log WHERE business_id = $1 ORDER BY created_at DESC LIMIT 40", [ctx.business.id]) : [];
  const proven = o.gateway_active ? Boolean(await q1("SELECT 1 AS x FROM payments WHERE outlet_id = $1 AND online AND purpose = 'booking' AND status IN ('paid','refund_due','refunded') LIMIT 1", [o.id])) : false;
  const hitpay = !o.gateway_active ? "none" : proven ? "connected" : "checking";
  const feed = `${appUrl()}/api/ics/outlet/${o.ics_token}.ics`;
  return (
    <>
      <PageHeader title="Settings" sub={o.name} />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Booking page" sub="What customers see, and the rules for booking.">
          <form action={saveOutletAction} className="grid gap-3 sm:grid-cols-2">
            <Field label="Outlet name"><input name="name" required className="bk-input" defaultValue={o.name} /></Field>
            <Field label="Area"><input name="area" className="bk-input" defaultValue={o.area} /></Field>
            <Field label="Address" className="sm:col-span-2"><input name="address" className="bk-input" defaultValue={o.address} /></Field>
            <Field label="Counter phone"><input name="phone" type="tel" className="bk-input" defaultValue={o.phone} /></Field>
            <input type="hidden" name="cover_image" value={o.cover_image} />
            <Field label="Description" className="sm:col-span-2"><textarea name="description" rows={3} maxLength={1000} className="bk-input" defaultValue={o.description} /></Field>
            <Field label="Map latitude" hint="Optional. Without it the address is used."><input name="lat" inputMode="decimal" className="bk-input" defaultValue={o.lat ?? ""} /></Field>
            <Field label="Map longitude"><input name="lng" inputMode="decimal" className="bk-input" defaultValue={o.lng ?? ""} /></Field>
            <Field label="Google review link" className="sm:col-span-2"><input name="google_review_url" type="url" className="bk-input" defaultValue={o.google_review_url} /></Field>
            {ctx.business.plan === "launch" ? <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900 sm:col-span-2 dark:bg-blue-950 dark:text-blue-200">As a founding venue, bookings on your page are paid in full online, so the deposit settings below do not apply until you move to a paid package.</p> : null}
            <Field label="Deposit"><select name="deposit_type" className="bk-input" defaultValue={o.deposit_type}><option value="percent">Percentage of the price</option><option value="fixed">Fixed amount in RM</option></select></Field>
            <Field label="Deposit value" hint="50 means 50%, or RM50 if fixed. Use 100% to take full payment."><input name="deposit_value" type="number" min={0} className="bk-input" defaultValue={o.deposit_value} /></Field>
            <Field label="Free cancellation until (hours before)"><input name="cancel_hours" type="number" min={0} max={168} className="bk-input" defaultValue={o.cancel_hours} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold"><input type="checkbox" name="published" defaultChecked={o.published} /> Published and bookable</label>
            <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="notify_email" defaultChecked={o.notify_email} className="mt-1" /><span><span className="font-semibold">Email the owner and managers</span> when a customer books or cancels online</span></label>
            <div className="sm:col-span-2"><Submit>Save</Submit></div>
          </form>
        </Card>
        <div className="space-y-5">
          <Card title="Cover photo" sub="Shown at the top of your booking page and on your listing.">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {o.cover_image ? <img src={o.cover_image} alt="Current cover" className="mb-3 aspect-[16/9] w-full rounded-xl object-cover" /> : null}
            <form action={uploadPhotoAction} className="flex flex-wrap items-end gap-2">
              <Field label="Upload a photo" hint="JPEG, PNG or WebP, up to 4 MB. A wide photo works best." className="min-w-0 flex-1"><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required className="bk-input" /></Field>
              <Submit>Upload</Submit>
            </form>
          </Card>
          <Card title="DuitNow QR at the counter" sub="Your own bank or e-wallet QR. Staff show it on the counter screen and the customer scans it." actions={o.duitnow_qr ? <Badge tone="green">Added</Badge> : <Badge tone="amber">Not added</Badge>}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {o.duitnow_qr ? <img src={o.duitnow_qr} alt="Your DuitNow QR" className="mb-3 w-40 rounded-xl border border-zinc-200 bg-white p-2 dark:border-zinc-700" /> : null}
            {owner ? (
              <>
                <form action={uploadCounterQrAction} className="flex flex-wrap items-end gap-2">
                  <Field label={o.duitnow_qr ? "Replace the QR image" : "Upload your QR image"} hint="A screenshot or photo of the QR from your bank app. JPEG, PNG or WebP, up to 4 MB." className="min-w-0 flex-1"><input type="file" name="qr" accept="image/jpeg,image/png,image/webp" required className="bk-input" /></Field>
                  <Submit>Upload</Submit>
                </form>
                {o.duitnow_qr ? <form action={uploadCounterQrAction} className="mt-3"><input type="hidden" name="remove" value="1" /><Submit className="bk-btn-danger" confirm="Remove your DuitNow QR from the counter screen?">Remove</Submit></form> : null}
              </>
            ) : <p className="bk-muted text-sm">Only the owner can change this.</p>}
            <p className="bk-muted mt-3 text-xs">This is for payments taken at the counter. The money goes straight to your bank, and staff confirm it arrived before pressing Take payment. To let customers pay when they book online, connect HitPay below.</p>
          </Card>
          <Card title="Online deposits" sub="Deposits by DuitNow QR and FPX go straight into your own HitPay account." actions={hitpay === "connected" ? <Badge tone="green">Connected</Badge> : hitpay === "checking" ? <Badge tone="blue">Checking</Badge> : <Badge tone="amber">Not connected</Badge>}>
            <div className="mb-4 rounded-xl bg-zinc-50 p-4 text-sm leading-relaxed text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              {hitpay === "connected" ? (
                <p><strong className="text-zinc-950 dark:text-white">Connected.</strong> A customer has paid online and the booking was confirmed. Nothing more to do.</p>
              ) : hitpay === "checking" ? (
                <p><strong className="text-zinc-950 dark:text-white">Checking.</strong> HitPay accepted your keys, but no customer payment has come through yet. Next: open your booking page on a phone, book a slot and pay it. When the ticket shows as paid, this turns to Connected.</p>
              ) : (
                <>
                  <p><strong className="text-zinc-950 dark:text-white">Not connected.</strong> Customers pay at the counter until you connect HitPay. HitPay is the licensed payment company that collects DuitNow QR and FPX payments and pays them into your bank account. BookItLah never holds your money.</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>Open an account at hitpayapp.com and finish its verification. Have ready your SSM registration, the owner's IC and your business bank account details.</li>
                    <li>In HitPay, go to Payment Gateway, API Keys, and copy the API key and the salt.</li>
                    <li>Paste both below.</li>
                  </ol>
                </>
              )}
            </div>
            {owner ? (
              <>
                <form action={saveGatewayAction} className="space-y-3">
                  <Field label="HitPay API key"><input name="api_key" type="password" autoComplete="off" required className="bk-input" placeholder={o.gateway_active ? "Saved. Enter a new key to replace it." : ""} /></Field>
                  <Field label="HitPay salt"><input name="salt" type="password" autoComplete="off" required className="bk-input" /></Field>
                  <Submit>{o.gateway_active ? "Replace keys" : "Connect HitPay"}</Submit>
                </form>
                {o.gateway_active ? <form action={saveGatewayAction} className="mt-3"><input type="hidden" name="off" value="1" /><Submit className="bk-btn-danger" confirm="Turn off online deposits? Customers will pay at the counter.">Turn off online deposits</Submit></form> : null}
                <p className="bk-muted mt-3 text-xs">Find both in your HitPay dashboard under Payment Gateway, API Keys. They are stored encrypted and never shown again. {ctx.business.plan === "launch" ? "As a founding venue you pay 5% of each successful booking paid online, with no cap, and your booking page opens once HitPay is connected." : "BookItLah charges 2% of each online booking, capped at RM100 per outlet each month."} HitPay's own charges are separate.</p>
              </>
            ) : <p className="bk-muted text-sm">Only the owner can connect the payment gateway.</p>}
          </Card>
          <Card title="Calendar sync" sub="Subscribe to this private link in Google Calendar, Apple Calendar or Outlook to see every booking there.">
            <p className="break-all rounded-lg bg-zinc-100 px-3 py-2 text-xs dark:bg-zinc-800">{feed}</p>
            <div className="mt-3 flex flex-wrap gap-2"><CopyButton text={feed} label="Copy link" /><form action={rotateFeedAction}><Submit className="bk-btn-ghost bk-btn-sm" confirm="Replace the link? Calendars using the old one stop updating.">Replace link</Submit></form></div>
            <p className="bk-muted mt-3 text-xs">In Google Calendar: Other calendars, From URL. Google refreshes subscribed calendars every few hours, so new bookings can take a while to appear there.</p>
          </Card>
        </div>
      </div>
      {owner ? (
        <Card title="Security and access log" sub="Who did what in your account. The last 40 entries." className="mt-5">
          {log.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th><th>IP address</th></tr></thead><tbody>
              {log.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{new Date(l.created_at).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" })}</td><td>{l.actor}</td><td className="font-semibold">{l.action}</td><td>{l.detail}</td><td>{l.ip}</td></tr>)}
            </tbody></table></TableWrap>
          ) : <p className="bk-muted text-sm">Nothing recorded yet.</p>}
        </Card>
      ) : null}
    </>
  );
}
