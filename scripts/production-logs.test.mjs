import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transform } from "esbuild";
import { productionLogStripping } from "./production-logs.mjs";

// Launch checklist #11: what a page logs to the console must not reach production builds.

test("production minification removes console.log and console.debug, keeps warnings and errors", async () => {
  const source = `
    export function signIn(data) {
      console.log("[Auth] login response", data);
      console.debug("payment", data.signature);
      console.warn("slow network");
      console.error("sign-in failed");
      return data.ok;
    }`;
  const { code } = await transform(source, { ...productionLogStripping, minify: true, format: "esm" });
  // The calls are gone; nothing is printed (esbuild may keep a bare property read).
  assert.doesNotMatch(code, /console\.log|console\.debug|login response|"payment"/);
  assert.match(code, /console\.warn/);
  assert.match(code, /console\.error/);
});

test("the Vite build uses the log stripping", () => {
  const config = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.match(config, /import \{ productionLogStripping \} from "\.\/scripts\/production-logs\.mjs";/);
  assert.match(config, /esbuild: command === "build" \? productionLogStripping : undefined/);
});
