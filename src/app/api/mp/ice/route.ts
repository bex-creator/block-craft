import { json, preflight } from "@/lib/mp";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/**
 * ICE server list. STUN for direct NAT traversal + TURN relay as the fallback for strict NATs /
 * corporate networks. Configure your own relay with TURN_URLS (comma separated), TURN_USERNAME and
 * TURN_CREDENTIAL; otherwise a public best-effort relay is offered.
 */
export async function GET() {
  const iceServers: { urls: string | string[]; username?: string; credential?: string }[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
  ];
  const urls = (process.env.TURN_URLS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (urls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({ urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
  } else {
    iceServers.push({
      urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp", "turns:openrelay.metered.ca:443?transport=tcp"],
      username: "openrelayproject",
      credential: "openrelayproject",
    });
  }
  return json({ iceServers, relayConfigured: urls.length > 0 });
}
