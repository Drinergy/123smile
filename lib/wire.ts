import { createClient } from "@supabase/supabase-js";
import { myId } from "./me";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const server =
  url && publicKey
    ? createClient(url, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        // Lets the last call, leaving the booth, finish after the page has closed. Browsers limit how much may do so at once.
        global: { fetch: (input, init) => fetch(input, { ...init, keepalive: String(input).endsWith("/leave") }) },
      })
    : null;

/** Calls a function in the database. Throws when it says no, with a `code`, or can't be reached, without one. */
export async function ask<T>(name: string, args: object): Promise<T> {
  if (!server) throw new Error("No Supabase keys. See .env.example.");
  const { data, error } = await server.rpc(name, args).abortSignal(AbortSignal.timeout(8000));
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

/** Sends without a line of its own. */
const post = (topic: string, event: string) =>
  void fetch(`${url}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: { apikey: publicKey ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ topic, event, payload: {} }] }),
    keepalive: true,
  }).catch(() => {}); // They also look on their own now and then.

type Hear = () => void;

/** Anyone with the code can send on this line, so it only ever says "go and look". What is true comes from the database. */
function open(code: string) {
  const all = new Map<string, Set<Hear>>();
  const tell = (event: string) => all.get(event)?.forEach((hear) => hear());
  const on = (event: string, hear: Hear) => {
    if (!all.has(event)) all.set(event, new Set());
    all.get(event)!.add(hear);
    return () => void all.get(event)!.delete(hear);
  };
  // One line for everyone, and one for only this person. A message costs one for each browser that hears it.
  const up = new Set<string>();
  const channels = server ? [`booth:${code}`, `booth:${code}:${myId()}`].map((topic) => {
    const channel = server.channel(topic);
    return channel
      .on("broadcast", { event: "*" }, ({ event }) => tell(`heard ${event}`))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") up.add(topic);
        else up.delete(topic);
        if (live()) tell("ready");
      });
  }) : [];
  const live = () => up.size === 2;
  return {
    live,
    /** Everyone hears this, even when this browser's own line is down. */
    send: (event: string) => void (live() ? channels[0].send({ type: "broadcast", event, payload: {} }) : post(`booth:${code}`, event)),
    /** Only `to` hears this. */
    whisper: (to: string, event: string) => post(`booth:${code}:${to}`, event),
    on: (event: string, hear: Hear) => on(`heard ${event}`, hear),
    /** Runs once connected, and again after every reconnect. */
    ready: (run: () => void) => {
      if (live()) run();
      return on("ready", run);
    },
    close: () => channels.forEach((channel) => server!.removeChannel(channel)),
  };
}

const wires = new Map<string, { wire: ReturnType<typeof open>; users: number }>();

/** The line everyone in a booth shares. Call `release` when done. */
export function wireTo(code: string) {
  const line = wires.get(code) ?? { wire: open(code), users: 0 };
  wires.set(code, line);
  line.users++;
  const release = () => {
    line.users--;
    // A moment later, so a goodbye still goes out and a remount can keep the same line.
    setTimeout(() => {
      if (line.users || wires.get(code) !== line) return;
      wires.delete(code);
      line.wire.close();
    }, 500);
  };
  return { ...line.wire, release };
}
