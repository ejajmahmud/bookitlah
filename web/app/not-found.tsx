import { Logo } from "@/components/ui";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <Logo />
      <h1 className="bk-h1 mt-8">Page not found</h1>
      <p className="bk-muted mt-2 text-sm">The page you are looking for does not exist or has moved.</p>
      <Link href="/" className="bk-btn mt-6">Back to home</Link>
    </main>
  );
}
