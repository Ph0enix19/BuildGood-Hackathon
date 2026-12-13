import { after } from "node:test";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";
import { localDatabase } from "../../scripts/local-db";
import { closeDatabase } from "@/server/db";

const url = localDatabase();
const admin = new Client({ connectionString: url.href });
const name = "buildgood_test_" + randomUUID().replaceAll("-", "");
url.pathname = "/" + name;
export const db = new Client({ connectionString: url.href });
let created = false;

export async function createDatabase() {
  await admin.connect();
  await admin.query("create database " + name + " template template0");
  created = true;
  await db.connect();
  // New databases share the local Supabase roles. Only the auth user ID is needed for the FK.
  await db.query("create schema auth; create table auth.users(id uuid primary key)");
  process.env.DATABASE_URL = url.href;
  process.env.TRUSTED_CLIENT_IP_HEADER = "x-test-client";
}

export async function migrate(file: string) {
  await db.query(readFileSync("supabase/migrations/" + file, "utf8"));
}

export async function setupDatabase() {
  await createDatabase();
  for (const file of readdirSync("supabase/migrations").filter(file => file.endsWith(".sql")).sort()) {
    await migrate(file);
  }
}

after(async () => {
  await closeDatabase();
  await db.end();
  if (created) await admin.query("drop database " + name);
  await admin.end();
});
