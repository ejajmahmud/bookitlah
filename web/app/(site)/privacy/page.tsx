import { Legal } from "../legal";

export const metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <Legal title="Privacy Policy" updated="22 December 2026">
      <section><h2>Who we are</h2><p>BookItLah is operated by Zylax Technologies, Kuala Lumpur, Malaysia. This policy explains what personal data we handle and why, in line with the Personal Data Protection Act 2010.</p></section>
      <section><h2>What we collect</h2><ul>
        <li>Account details: name, email address, mobile number and a protected (hashed) password.</li>
        <li>Booking details: the venue, service, date and time you book, and notes you add.</li>
        <li>Payment records: amount, status and gateway reference. Card and bank details are entered on the payment gateway's page and never reach our servers.</li>
        <li>Technical data: IP address and sign-in activity, used for security.</li>
      </ul></section>
      <section><h2>How we use it</h2><ul>
        <li>To make, confirm and manage your bookings, and to send tickets, invoices and reminders by email or WhatsApp.</li>
        <li>To let the venue you booked with serve you. Each venue sees only the customers and bookings of its own outlets.</li>
        <li>To send offers from a venue you have booked with, if you have not opted out. Every offer has an unsubscribe link, and you can reply STOP on WhatsApp.</li>
        <li>To keep the service secure and to meet legal obligations.</li>
      </ul></section>
      <section><h2>Who we share it with</h2><p>The venue you book with, our payment gateway (HitPay), our email and messaging providers (Microsoft 365, Meta WhatsApp), and our hosting provider. Venues on a Pro or Multi-branch package may use an AI Assistant; questions they ask are processed by Anthropic together with summary figures of their own business. We do not sell personal data.</p></section>
      <section><h2>Keeping and deleting</h2><p>We keep booking and invoice records for as long as the venue needs them for its accounts, normally seven years. You can ask us to correct or delete your account data at any time.</p></section>
      <section><h2>Your choices</h2><p>To see, correct or delete your data, or to withdraw consent to marketing, email <a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a>. We answer within 21 days.</p></section>
      <section><h2>Cookies</h2><p>We use only the cookies needed to keep you signed in and remember your language and theme. We do not use advertising cookies.</p></section>
    </Legal>
  );
}
