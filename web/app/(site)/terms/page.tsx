import { Legal } from "../legal";

export const metadata = { title: "Terms of Service" };

export default function Terms() {
  return (
    <Legal title="Terms of Service" updated="22 December 2026">
      <section><h2>The service</h2><p>BookItLah, operated by Zylax Technologies, lets customers book slots at venues and lets venues manage bookings, counter sales, staff and stock. By using it you agree to these terms.</p></section>
      <section><h2>For customers</h2><ul>
        <li>Your booking is a contract between you and the venue. The venue provides the service and sets its prices, deposit and cancellation window.</li>
        <li>A deposit paid online secures your slot. If you cancel inside the venue's free cancellation window, the deposit is returned to your original payment method. After that window, or if you do not show up, the venue may keep it.</li>
        <li>Give accurate contact details so tickets, invoices and reminders reach you.</li>
      </ul></section>
      <section><h2>For venues</h2><ul>
        <li>Packages, prices and limits are as published on the pricing page. A new business pays for its first month or year when it signs up, with no setup fee, and may cancel anytime. A 14-day trial with no payment is available on request.</li>
        <li>Subscriptions are billed in advance, monthly or yearly. Yearly billing on Starter or Pro costs the same as 10 months.</li>
        <li>We charge 2% of each booking a customer pays for online, capped at RM100 per outlet each month. Walk-ins, cash and counter sales carry no commission. Payment gateway charges are separate and are between you and the gateway.</li>
        <li>If an invoice is unpaid 7 days after it is due, the account is suspended until it is settled. Your data is kept.</li>
        <li>You are responsible for the accuracy of your listing, for serving the bookings you accept, and for your own tax and invoicing obligations.</li>
        <li>You must have a lawful basis to contact your customers and must honour opt-outs.</li>
      </ul></section>
      <section><h2>Founding venue offer</h2><p>Venues that join the founding venue offer accept a separate one-year agreement on screen: the Pro package with no subscription for a fixed term of 12 months, 5% of every successful booking paid online with no cap, bookings on the booking page paid in full online, at least one paid online booking every 60 days to keep the place, and an early exit fee of RM149 for each month left if the venue ends the agreement early, waived where BookItLah was at fault. The offer is for the first 60 venues only. Where that agreement differs from these terms, it applies during the free period.</p></section>
      <section><h2>Acceptable use</h2><p>Do not misuse the service, attempt to access another business's data, or use it for unlawful activity. We may suspend accounts that do.</p></section>
      <section><h2>Availability and liability</h2><p>We work to keep BookItLah available and accurate but provide it as is. To the extent the law allows, our liability to a venue is limited to the subscription fees paid in the three months before the claim.</p></section>
      <section><h2>Changes and law</h2><p>We may update these terms and will tell account holders by email before material changes take effect. These terms are governed by the laws of Malaysia.</p></section>
      <section><h2>Contact</h2><p>Email <a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a> or call 012-510 9716.</p></section>
    </Legal>
  );
}
