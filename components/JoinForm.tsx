"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { parseCode } from "@/lib/booth";
import { boothExists } from "@/lib/room";
import { useReady } from "@/lib/useReady";
import { Icon } from "./art";

export function JoinForm({ primary }: { primary?: boolean }) {
  const router = useRouter();
  const ready = useReady();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; at: number }>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const code = parseCode(input.current!.value);
    const here = location.pathname;
    let found = false;
    let offline = false;
    setBusy(true);
    try {
      found = !!code && (await boothExists(code));
    } catch {
      offline = true;
    }
    if (location.pathname !== here) return; // They changed their mind and left.
    if (found) return router.push(`/b/${code}`);
    setBusy(false);
    const text = offline ? "We couldn’t reach the booth. Check your connection, then try again." : code ? `There’s no booth called ${code}. Check the code with whoever sent it.` : "That doesn’t look like an invite. Paste the whole link, or type its six-character code.";
    setError({ text, at: Date.now() });
    input.current!.focus();
  }

  return (
    <form className="join-form" onSubmit={submit} noValidate>
      <label htmlFor="invite">Invite link or code</label>
      <div className="join-row">
        <input
          ref={input}
          id="invite"
          name="invite"
          placeholder="7F3KQM"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={!!error}
          aria-describedby={error ? "invite-error" : undefined}
          onInput={() => setError(undefined)}
        />
        <button type="submit" className={`button ${primary ? "red" : "dark"}`} disabled={busy || !ready}>{busy ? "Finding it" : "Join"} <Icon name="arrow" /></button>
      </div>
      {/* A new key each time, so the same message is read out again. */}
      {error && <p key={error.at} id="invite-error" className="error" role="alert"><Icon name="alert" />{error.text}</p>}
    </form>
  );
}
