import { cpSync } from "node:fs";

// Keep Vite's original asset paths when Next.js hosts the same screens.
for (const folder of ["assets", "fonts"]) {
  cpSync("frontend/public/" + folder, "public/" + folder, { recursive: true });
}
await import("../frontend/scripts/verifier.mjs");
