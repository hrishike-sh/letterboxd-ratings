import { build } from "esbuild";
import { copyFile, readFile, writeFile } from "node:fs/promises";

const shared = !process.argv.includes("--standalone");
const outdir = shared ? "dist" : "dist-standalone";
const api = shared ? new URL(process.env.RATINGS_API || "http://127.0.0.1:43127") : null;
if (api && api.protocol !== "https:" && api.origin !== "http://127.0.0.1:43127") {
  throw new Error("Use HTTPS for a remote ratings service");
}
const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
if (api) {
  manifest.host_permissions.push(api.protocol + "//" + api.hostname + "/*");
  manifest.permissions.push("alarms");
  manifest.content_scripts.push({
    matches: ["https://letterboxd.com/film/*"], js: ["letterboxd.js"], run_at: "document_idle",
  });
}
await build({
  entryPoints: ["src/sites/netflix.ts", "src/sites/letterboxd.ts", "src/background.ts", "src/popup.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  outdir,
  entryNames: "[name]",
  define: { RATINGS_API: JSON.stringify(api?.origin ?? "") },
});
await writeFile(outdir + "/manifest.json", JSON.stringify(manifest, null, 2));
for (const file of ["content.css", "popup.html"]) await copyFile("src/" + file, outdir + "/" + file);
