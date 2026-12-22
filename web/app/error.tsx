"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="bk-h1">Something went wrong</h1>
      <p className="bk-muted mt-2 text-sm">Please try again. If it keeps happening, contact hello@bookitlah.my.</p>
      <button onClick={() => reset()} className="bk-btn mt-6">Try again</button>
    </main>
  );
}
