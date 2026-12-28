import { parseCode } from "@/lib/booth";
import { server } from "@/lib/wire";

const STUN = [{ urls: "stun:stun.cloudflare.com:3478" }];

/** How two browsers find each other. The relay costs money past its free amount, so it is only for people with a real booth. */
export async function GET(request: Request) {
  const { CLOUDFLARE_TURN_KEY_ID: id, CLOUDFLARE_TURN_KEY_API_TOKEN: token } = process.env;
  const code = parseCode(new URL(request.url).searchParams.get("code") ?? "");
  if (!id || !token || !server || !code) return Response.json(STUN);
  try {
    const { data: booth } = await server.rpc("read_booth", { p_code: code });
    if (!booth) return Response.json(STUN);
    const answer = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 6 * 60 * 60 }),
      signal: AbortSignal.timeout(5000),
    });
    return Response.json(answer.ok ? (await answer.json()).iceServers : STUN);
  } catch {
    return Response.json(STUN); // Most people still connect without the relay.
  }
}
