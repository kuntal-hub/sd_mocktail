/**
 * Runs once when the server starts. Node-only work lives in instrumentation-node.ts so the Edge
 * build never sees Node APIs (Next.js instrumentation guide).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
