import { build } from "esbuild";
import { copyFile } from "node:fs/promises";

await build({
  entryPoints: ["src/content.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  outfile: "dist/content.js",
});
await copyFile("src/manifest.json", "dist/manifest.json");
await copyFile("src/content.css", "dist/content.css");
