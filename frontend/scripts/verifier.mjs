import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Both builds emit one portable HTML file with no dependencies at runtime.
const root = fileURLToPath(new URL("../", import.meta.url));
const result = await build({
  absWorkingDir: root, entryPoints: ["src/offline.ts"], bundle: true,
  nodePaths: [root + "node_modules"], write: false, platform: "browser", target: "es2022", minify: true,
});
mkdirSync("public", { recursive: true });
writeFileSync("public/verify.html", `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Barakah Scan | Offline signature check</title>
<style>
body{margin:6vh auto;padding:0 1rem;max-width:38rem;font:1rem/1.55 system-ui;color:#163528;background:#fafbf8}
h1{font: bold 2rem Georgia} label,output{display:block;margin:1.4rem 0;font-weight:600}
input,button,pre{box-sizing:border-box;display:block;width:100%;padding:.8rem;border-radius:.7rem;border:1px solid #aabbab;background:white}
input{margin-top:.4rem}button{background:#18412b;color:white;font:inherit;cursor:pointer}
pre{white-space:pre-wrap;overflow-wrap:anywhere}pre:empty{display:none}
</style>
<main><strong>Barakah Scan</strong><h1>Check a signed revision</h1>
<p>Open a downloaded revision and enter the publisher's public key from a source you trust. This check runs offline. A signature cannot establish whether a claim is true.</p>
<form><label>Signed revision in JSON<input required type="file" id="file" accept=".json,application/json"></label>
<label>Trusted public key, 64 lowercase hexadecimal characters<input required id="key" spellcheck="false" autocomplete="off"></label>
<button>Verify signature</button><output aria-live="polite"></output><pre></pre></form></main>
<script>${result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script></html>`);
