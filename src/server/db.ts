import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

let pool: Pool | undefined;

export async function query<T extends QueryResultRow>(sql: string, params: unknown[] = []) {
  return transaction(async client => (await client.query<T>(sql, params)).rows);
}

export async function transaction<T>(action: (client: PoolClient) => Promise<T>) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Missing DATABASE_URL");
  if (!pool) {
    pool = new Pool({ connectionString, max: 6, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000 });
    pool.on("error", () => console.error("Idle database connection failed"));
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("set local role service_role");
    await client.query("set local statement_timeout = '8s'");
    const result = await action(client);
    await client.query("commit");
    client.release();
    return result;
  } catch (error) {
    // Discard this connection to roll back and clear the role even after network errors.
    client.release(true);
    throw error;
  }
}

export async function closeDatabase() {
  await pool?.end();
  pool = undefined;
}
