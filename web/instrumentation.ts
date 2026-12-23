export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production") {
    const { startJobs } = await import("./lib/jobs");
    startJobs();
  }
}

export async function onRequestError(err: unknown, request: { path?: string }) {
  // Loaded only in the Node.js runtime, so the database driver never reaches the edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { reportError } = await import("./lib/error-report");
    await reportError(err, String(request?.path ?? ""));
  }
}
