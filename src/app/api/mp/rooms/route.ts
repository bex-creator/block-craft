import { pool } from "@/db";
import { CORS, cleanCode, ensureSchema, json, newCode, newToken, preflight, sweep } from "@/lib/mp";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/** Create a room (host). Returns a short code plus a secret host token. */
export async function POST(req: Request) {
  await ensureSchema();
  const body = await req.json().catch(() => ({}));
  const hostName = String(body.hostName ?? "Host").slice(0, 20) || "Host";
  const worldName = String(body.worldName ?? "World").slice(0, 32) || "World";
  const maxPlayers = Math.max(2, Math.min(16, Number(body.maxPlayers) || 8));
  // a host that is re-creating a room after a refresh may ask for its previous code back
  const wantCode = cleanCode(body.code);
  const token = newToken();
  if (Math.random() < 0.1) sweep().catch(() => {});
  if (wantCode.length === 6 && body.token) {
    const r = await pool.query(`UPDATE mp_rooms SET closed=false, last_seen=now(), host_name=$3, world_name=$4 WHERE code=$1 AND host_token=$2 RETURNING code`, [wantCode, String(body.token), hostName, worldName]);
    if (r.rowCount) return json({ code: wantCode, token: String(body.token), resumed: true });
  }
  for (let i = 0; i < 8; i++) {
    const code = newCode();
    const r = await pool.query(
      `INSERT INTO mp_rooms (code, host_token, host_name, world_name, max_players) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING RETURNING code`,
      [code, token, hostName, worldName, maxPlayers],
    );
    if (r.rowCount) return json({ code, token });
  }
  return json({ error: "Could not allocate a room code, try again" }, 503);
}

/** Look a room up (guest): is it real, who hosts it, is the host online? */
export async function GET(req: Request) {
  await ensureSchema();
  const code = cleanCode(new URL(req.url).searchParams.get("code"));
  if (code.length < 4) return json({ exists: false, reason: "bad-code" }, 404);
  const r = await pool.query(
    `SELECT host_name, world_name, max_players, closed, EXTRACT(EPOCH FROM (now()-last_seen)) AS idle FROM mp_rooms WHERE code=$1`,
    [code],
  );
  if (!r.rowCount) return json({ exists: false, reason: "not-found" }, 404);
  const row = r.rows[0];
  return json({ exists: true, closed: row.closed, online: !row.closed && Number(row.idle) < 25, hostName: row.host_name, worldName: row.world_name, maxPlayers: row.max_players });
}

/** Close a room (host leaves). */
export async function DELETE(req: Request) {
  await ensureSchema();
  const code = cleanCode(new URL(req.url).searchParams.get("code"));
  const token = req.headers.get("x-host-token") ?? new URL(req.url).searchParams.get("token") ?? "";
  await pool.query(`UPDATE mp_rooms SET closed=true WHERE code=$1 AND host_token=$2`, [code, token]);
  await pool.query(`DELETE FROM mp_signals WHERE code=$1`, [code]);
  return new Response(null, { status: 204, headers: CORS });
}
