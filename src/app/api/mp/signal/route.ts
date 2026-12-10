import { pool } from "@/db";
import { cleanCode, ensureSchema, json, preflight, sleep } from "@/lib/mp";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const OPTIONS = preflight;

const ID_RE = /^[a-z0-9]{3,24}$/;
const KINDS = new Set(["join", "offer", "answer", "ice", "bye"]);

async function authHost(code: string, token: string) {
  const r = await pool.query(`SELECT 1 FROM mp_rooms WHERE code=$1 AND host_token=$2 AND closed=false`, [code, token]);
  return !!r.rowCount;
}

/** Deliver a signaling message (offer / answer / ICE candidate / join / bye) to a peer's mailbox. */
export async function POST(req: Request) {
  await ensureSchema();
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: "bad json" }, 400);
  const code = cleanCode(b.code), from = String(b.from ?? ""), to = String(b.to ?? ""), kind = String(b.kind ?? "");
  const payload = typeof b.payload === "string" ? b.payload : JSON.stringify(b.payload ?? "");
  if (!KINDS.has(kind) || !(from === "host" || ID_RE.test(from)) || !(to === "host" || ID_RE.test(to)) || payload.length > 24000) return json({ error: "bad request" }, 400);
  const room = await pool.query(`SELECT closed FROM mp_rooms WHERE code=$1`, [code]);
  if (!room.rowCount) return json({ error: "room-not-found" }, 404);
  if (room.rows[0].closed) return json({ error: "room-closed" }, 410);
  if (from === "host" && !(await authHost(code, String(b.token ?? "")))) return json({ error: "forbidden" }, 403);
  const n = await pool.query(`SELECT count(*)::int AS n FROM mp_signals WHERE code=$1`, [code]);
  if (n.rows[0].n > 4000) return json({ error: "room busy" }, 429);
  await pool.query(`INSERT INTO mp_signals (code, to_id, from_id, kind, payload) VALUES ($1,$2,$3,$4,$5)`, [code, to, from, kind, payload]);
  return json({ ok: true });
}

/**
 * Long-poll the mailbox. Returns as soon as something arrives (or after `wait` ms) so signaling
 * feels instant without hammering the server. Messages are consumed (deleted) once delivered.
 */
export async function GET(req: Request) {
  await ensureSchema();
  const u = new URL(req.url);
  const code = cleanCode(u.searchParams.get("code")), id = u.searchParams.get("id") ?? "";
  const wait = Math.max(0, Math.min(20000, Number(u.searchParams.get("wait")) || 0));
  if (!(id === "host" || ID_RE.test(id))) return json({ error: "bad id" }, 400);
  const room = await pool.query(`SELECT closed, host_token FROM mp_rooms WHERE code=$1`, [code]);
  if (!room.rowCount) return json({ error: "room-not-found", closed: true }, 404);
  if (id === "host" && room.rows[0].host_token !== (u.searchParams.get("token") ?? "")) return json({ error: "forbidden" }, 403);
  const t0 = Date.now();
  for (;;) {
    if (id === "host") await pool.query(`UPDATE mp_rooms SET last_seen=now() WHERE code=$1`, [code]);
    const r = await pool.query(
      `DELETE FROM mp_signals WHERE id IN (SELECT id FROM mp_signals WHERE code=$1 AND to_id=$2 ORDER BY id LIMIT 60) RETURNING id, from_id, kind, payload`,
      [code, id],
    );
    if (r.rowCount) {
      const msgs = r.rows.sort((a, b) => a.id - b.id).map((x) => ({ id: x.id, from: x.from_id, kind: x.kind, payload: x.payload }));
      return json({ msgs, closed: room.rows[0].closed });
    }
    if (Date.now() - t0 >= wait || req.signal.aborted) return json({ msgs: [], closed: room.rows[0].closed });
    await sleep(250);
  }
}
