import { build } from "esbuild";
import { copyFile } from "node:fs/promises";

await build({
  entryPoints: ["src/sites/netflix.ts", "src/background.ts", "src/popup.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  outdir: "dist",
  entryNames: "[name]",
});
await copyFile("src/manifest.json", "dist/manifest.json");
await copyFile("src/content.css", "dist/content.css");
await copyFile("src/popup.html", "dist/popup.html");
