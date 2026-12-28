const random = (length: number) => crypto.getRandomValues(new Uint32Array(length)).join("-");

let me: { id: string; secret: string } | undefined;

let sure: Promise<unknown>;

let booth: string | undefined;
let cameBack = false;
let alone = false; // No other tab is using this identity.
type Kept = { code: string; id: string; secret: string; taken: string | null };
const kept = (): Kept | null => JSON.parse(localStorage.getItem("me") ?? "null");

/** Closing the browser ends the tab, so this is how a host is still the host when they open the link again. For the booth they were in last. */
export const remember = (code: string) => void (booth = code);
/** Leaving on purpose ends that, because someone else may use this browser next. */
export function forgetMe() {
  booth = undefined;
  if (kept()?.id === me?.id) localStorage.removeItem("me"); // Not what another tab left there.
}
/** Whether this tab just found out that another one has the booth open. True only once. */
export function openElsewhere() {
  const was = sessionStorage.getItem("elsewhere");
  sessionStorage.removeItem("elsewhere");
  return !!was;
}
/** Call before anything else here. */
export function comeBack(code: string) {
  const last = kept();
  if (me || sessionStorage.getItem("me") || last?.code !== code) return;
  cameBack = true;
  sessionStorage.setItem("me", JSON.stringify({ id: last.id, secret: last.secret }));
  if (last.taken) sessionStorage.setItem("taken", last.taken);
}

/** One identity per tab. It is only in the tab's storage while the page is away, so a reload keeps it but a copy of the tab gets its own. */
function mine() {
  if (me) return me;
  const stored = sessionStorage.getItem("me");
  const self = (me = stored ? JSON.parse(stored) : { id: random(2), secret: random(4) });
  const store = (away: boolean) => {
    if (!away) return sessionStorage.removeItem("me");
    sessionStorage.setItem("me", JSON.stringify(self));
    if (booth && alone) localStorage.setItem("me", JSON.stringify({ code: booth, ...self!, taken: sessionStorage.getItem("taken") } satisfies Kept));
  };
  store(document.hidden);
  addEventListener("pagehide", () => store(true));
  addEventListener("pageshow", () => store(document.hidden));
  document.addEventListener("visibilitychange", () => store(document.hidden)); // Phones close hidden pages without a word.
  // "Duplicate tab" on a hidden page copies it anyway. The copy finds the id in use, and starts again as someone new.
  // So does a second tab. A reloaded page may have to wait a moment for the old one to let go.
  sure = new Promise<void>((resolve) => {
    if (!navigator.locks) return resolve(); // Only on http, where there is no camera either.
    const hold = (lock: Lock | null) => (lock ? ((alone = true), resolve(), new Promise(() => {})) : Promise.reject());
    navigator.locks.request(self!.id, cameBack ? { ifAvailable: true } : { signal: AbortSignal.timeout(2000) }, hold).catch(() => {
      if (cameBack) sessionStorage.setItem("elsewhere", "yes");
      Object.assign(self!, { id: random(2), secret: random(4) });
      location.reload();
    });
  });
  return self;
}

export const myId = () => mine()!.id;
/** Proves to the server that this tab is who it says. Never sent to anyone else. */
export const mySecret = () => mine()!.secret;
/** Resolves once no other tab is using this identity. */
export const surelyMe = () => (mine(), sure);
