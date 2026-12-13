import { spawn } from "node:child_process";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { db, setupDatabase } from "../tests/database/local";

// The existing test helper validates loopback and drops only its own fresh database on exit.
test("local browser rehearsal", async () => {
  await setupDatabase();
  const users = [randomUUID(), randomUUID()];
  await db.query("insert into auth.users values ($1), ($2)", users);
  await db.query("insert into buildgood.reviewers values ($1, 'reviewer'), ($2, 'judge_sandbox')", users);
  const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" });

  const server = spawn(process.execPath, [
    "--import", "./scripts/rehearsal-services.mjs", "./node_modules/next/dist/bin/next",
    "start", "-H", "127.0.0.1", "-p", "3000",
  ], {
    stdio: ["ignore", "inherit", "inherit"], windowsHide: true,
    env: {
      ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "local-mock",
      TAVILY_API_KEY: "local-mock", GEMINI_API_KEY: "local-mock",
      PUBLISHER_ED25519_PRIVATE_KEY: key.toString("base64"),
      REHEARSAL_USERS: JSON.stringify(users),
    },
  });

  const stop = () => { if (server.exitCode === null) server.kill(); };
  console.log("Local rehearsal only. Auth and research responses are simulated. Use fictional data.");
  console.log("Open http://127.0.0.1:3000/manual after startup. Press Enter here to stop.");
  process.once("SIGINT", stop);
  process.stdin.once("data", stop);
  try {
    const [code] = await once(server, "exit");
    if (code) throw new Error("The rehearsal server stopped unexpectedly. Check port 3000.");
  } finally {
    process.off("SIGINT", stop);
    process.stdin.off("data", stop);
    process.stdin.pause();
  }
});
