import { Pool } from "pg"

// Locks get their own connections so that requests waiting their turn can't
// use up the connections the rest of the app needs.
const lockPool = new Pool({
  connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
  statement_timeout: 15000,
  idleTimeoutMillis: 2000,
  max: 4,
})

/**
 * Runs `fn` while holding a Postgres advisory lock named `key`, so only one
 * request at a time (across all servers) can be inside it. The lock belongs to
 * the transaction, so it is released on the connection that took it, even if
 * `fn` throws. Never call withLock from inside another withLock.
 */
export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const client = await lockPool.connect()
  try {
    await client.query("begin")
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [key])
    return await fn()
  } finally {
    await client.query("commit").catch(() => {})
    client.release()
  }
}
