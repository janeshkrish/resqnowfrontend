// Loads the app's own TypeScript, so training, the exam and the phone all use exactly the same code.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));

// Its own cache folder: sharing the app's would break a dev server or a browser test running at the same time.
export async function withApp(work) {
  const server = await createServer({ root: ROOT, cacheDir: join(tmpdir(), "thozhan-training-vite"), configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
  try { return await work((path) => server.ssrLoadModule(path)); } finally { await server.close(); }
}
