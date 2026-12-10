import { pool } from "@/db";

let ready: Promise<void> | null = null;

/** Create the signaling tables if `drizzle-kit push` has not been run (idempotent). */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await pool.query(`CREATE TABLE IF NOT EXISTS mp_rooms (
        code text PRIMARY KEY, host_token text NOT NULL, host_name text NOT NULL DEFAULT 'Host',
        world_name text NOT NULL DEFAULT 'World', max_players integer NOT NULL DEFAULT 8,
        closed boolean NOT NULL DEFAULT false, created_at timestamp NOT NULL DEFAULT now(), last_seen timestamp NOT NULL DEFAULT now())`);
      await pool.query(`CREATE TABLE IF NOT EXISTS mp_signals (
        id serial PRIMARY KEY, code text NOT NULL, to_id text NOT NULL, from_id text NOT NULL,
        kind text NOT NULL, payload text NOT NULL DEFAULT '', created_at timestamp NOT NULL DEFAULT now())`);
      await pool.query(`CREATE INDEX IF NOT EXISTS mp_signals_lookup ON mp_signals (code, to_id, id)`);
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Host-Token",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: CORS });
}

export function preflight() {
  return new Response(null, { status: 204, headers: CORS });
}

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L: easy to read aloud

export function newCode(len = 6): string {
  let s = "";
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  for (let i = 0; i < len; i++) s += ALPHABET[buf[i] % ALPHABET.length];
  return s;
}

export function newToken(): string {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function cleanCode(raw: unknown): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Housekeeping: drop dead rooms and old signals. Cheap, called opportunistically. */
export async function sweep() {
  await pool.query(`DELETE FROM mp_rooms WHERE last_seen < now() - interval '2 hours'`);
  await pool.query(`DELETE FROM mp_signals WHERE created_at < now() - interval '15 minutes'`);
  await pool.query(`DELETE FROM mp_signals WHERE code NOT IN (SELECT code FROM mp_rooms)`);
}
