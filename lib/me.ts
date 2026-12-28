const random = (length: number) => crypto.getRandomValues(new Uint32Array(length)).join("-");

let me: { id: string; secret: string } | undefined;

let sure: Promise<unknown>;

/** One identity per tab. It is only in storage while the page is away, so a reload keeps it but a copy of the tab gets its own. */
function mine() {
  if (me) return me;
  const kept = sessionStorage.getItem("me");
  const self = (me = kept ? JSON.parse(kept) : { id: random(2), secret: random(4) });
  const store = (away: boolean) => (away ? sessionStorage.setItem("me", JSON.stringify(self)) : sessionStorage.removeItem("me"));
  store(document.hidden);
  addEventListener("pagehide", () => store(true));
  addEventListener("pageshow", () => store(document.hidden));
  document.addEventListener("visibilitychange", () => store(document.hidden)); // Phones close hidden pages without a word.
  // "Duplicate tab" on a hidden page copies it anyway. The copy finds the id in use, and starts again as someone new.
  // A reloaded page may have to wait a moment for the old one to let go.
  sure = new Promise<void>((resolve) => {
    if (!navigator.locks) return resolve(); // Only on http, where there is no camera either.
    const hold = () => (resolve(), new Promise(() => {}));
    navigator.locks.request(self!.id, { signal: AbortSignal.timeout(2000) }, hold).catch(() => {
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
