import { redirect } from "next/navigation";

// Older payment links returned here. Bookings now return to their own ticket page.
export default function OldSuccess() {
  redirect("/my");
}
