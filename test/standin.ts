// Plays Supabase on this computer: the real SQL, and the part of Realtime the app uses. Run `npm run standin`, see .env.example.
// Booths go when it stops.
import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { callAs, openDatabase } from "./database.ts";

const LAG_MS = Number(process.env.LAG_MS ?? 80); // One way, like a server in another country.
const lag = () => new Promise((resolve) => setTimeout(resolve, LAG_MS));

const call = callAs(await openDatabase(), "127.0.0.1");
const away = new Set<string>(); // Tests visit /away/CODE and /back/CODE to take the server down for one booth and bring it back.

const slow = new Set<string>(); // After /slow/CODE/tap, the next tap there works but its answer never comes.

const http = createServer(async (request, response) => {
  const [, how, code] = request.url!.split("/");
  const path = request.url!.split("/").pop()!;
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
  if (request.method === "OPTIONS") return response.writeHead(204, headers).end();
  if (how === "slow") {
    slow.add(`${code} ${path}`);
    return response.writeHead(200, headers).end();
  }
  if (how === "away" || how === "back") {
    if (how === "back") away.delete(code);
    else {
      away.add(code);
      for (const socket of sockets.clients) if (topics.get(socket)?.has(`realtime:booth:${code}`)) socket.terminate();
    }
    return response.writeHead(200, headers).end();
  }
  let body = "";
  for await (const part of request) body += part;
  if (away.has(JSON.parse(body).p_code)) return request.socket.destroy();
  if (path === "broadcast") {
    for (const { topic, event, payload } of JSON.parse(body).messages) {
      const text = JSON.stringify([null, null, `realtime:${topic}`, "broadcast", { type: "broadcast", event, payload }]);
      for (const socket of sockets.clients) if (topics.get(socket)?.has(`realtime:${topic}`)) lag().then(() => socket.send(text));
    }
    return response.writeHead(202, headers).end();
  }
  const lost = slow.delete(`${JSON.parse(body).p_code} ${JSON.parse(body).p_what}`);
  await lag();
  const [status, answer] = await call(path, JSON.parse(body)).then(
    (value) => [200, value ?? null] as const,
    (error) => [400, { code: error.code, message: error.message }] as const,
  );
  if (lost) return; // The browser gives up by itself.
  await lag();
  response.writeHead(status, headers).end(JSON.stringify(answer));
});

const sockets = new WebSocketServer({ server: http });
const topics = new WeakMap<WebSocket, Set<string>>();
sockets.on("connection", (socket) => {
  topics.set(socket, new Set());
  socket.on("message", (raw: Buffer, isBinary) => {
    if (isBinary) {
      // A broadcast from supabase-js: kind, five lengths, one flag, then the parts they measure.
      const [, join, ref, topic, event, meta, encoding] = raw;
      const start = 7 + join + ref;
      const name = raw.toString("utf8", start, start + topic);
      const out = Buffer.concat([Buffer.from([4, topic, event, 0, encoding]), raw.subarray(start, start + topic + event), raw.subarray(start + topic + event + meta)]);
      for (const other of sockets.clients) if (other !== socket && topics.get(other)?.has(name)) lag().then(() => other.send(out));
      return;
    }
    const [join, ref, topic, event] = JSON.parse(raw.toString());
    if (event === "phx_join" && away.has(topic.split(":")[2])) return socket.terminate();
    if (event === "phx_join") topics.get(socket)!.add(topic);
    if (event === "phx_leave") topics.get(socket)!.delete(topic);
    lag().then(() => socket.send(JSON.stringify([join, ref, topic, "phx_reply", { status: "ok", response: { postgres_changes: [] } }])));
  });
});

http.listen(54321, () => console.log("Stand-in Supabase on http://localhost:54321"));
