import { createClient } from "@supabase/supabase-js";
import { myId } from "./me";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Without keys the app still works, between tabs of one browser. */
export const server =
  url && publicKey
    ? createClient(url, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        // Lets the last write, leaving the booth, finish after the page has closed.
        global: { fetch: (input, init) => fetch(input, { ...init, keepalive: typeof window !== "undefined" }) },
      })
    : null;

type Hear = (data: never) => void;
type Wire = {
  send: (event: string, data: unknown) => void;
  on: (event: string, hear: Hear) => () => void;
  /** Runs once connected, and again after every reconnect. */
  ready: (run: () => void) => () => void;
  /** Whose page is open right now. Null when nobody can tell. */
  present: () => Set<string> | null;
  close: () => void;
};

function listeners() {
  const all = new Map<string, Set<Hear>>();
  return {
    tell: (event: string, data?: unknown) => all.get(event)?.forEach((hear) => hear(data as never)),
    on: (event: string, hear: Hear) => {
      if (!all.has(event)) all.set(event, new Set());
      all.get(event)!.add(hear);
      return () => void all.get(event)!.delete(hear);
    },
  };
}

function open(code: string): Wire {
  const { tell, on } = listeners();
  if (!server) {
    const channel = new BroadcastChannel(`wire:${code}`);
    channel.onmessage = ({ data }) => tell(data.event, data.data);
    return {
      send: (event, data) => channel.postMessage({ event, data }),
      on,
      ready: (run) => (run(), () => {}),
      present: () => null,
      close: () => channel.close(),
    };
  }
  let up = false;
  const channel = server.channel(`booth:${code}`, { config: { presence: { key: myId() } } });
  channel
    .on("broadcast", { event: "*" }, ({ event, payload }) => tell(event, payload))
    .on("presence", { event: "leave" }, () => tell("gone"))
    .subscribe((status) => {
      up = status === "SUBSCRIBED";
      if (!up) return;
      channel.track({}).catch(() => {});
      tell("ready");
    });
  return {
    send: (event, data) => void (up && channel.send({ type: "broadcast", event, payload: data as object })),
    on,
    ready: (run) => {
      if (up) run();
      return on("ready", run);
    },
    present: () => (up ? new Set(Object.keys(channel.presenceState())) : null),
    close: () => void server!.removeChannel(channel),
  };
}

const wires = new Map<string, { wire: Wire; users: number }>();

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
