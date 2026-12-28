"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FIRST_THEME, LAYOUTS, type LayoutId } from "@/lib/booth";
import { createBooth } from "@/lib/room";
import { useReady } from "@/lib/useReady";
import { Icon, Sheet } from "./art";
import { Choice } from "./Choice";

export function CreateForm() {
  const router = useRouter();
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  const [layout, setLayout] = useState<LayoutId>("strip");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  // They may have picked one before the page was ready.
  useEffect(() => setLayout(new FormData(form.current!).get("layout") as LayoutId), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed("");
    try {
      router.push(`/b/${await createBooth(layout)}`);
    } catch (error) {
      setBusy(false);
      setFailed((error as { code?: string }).code === "P0429" ? "That’s a lot of booths from one place. Give it an hour, then try again." : "We couldn’t open a booth. Check your connection, then try again.");
    }
  }

  return (
    <form ref={form} className="create" onSubmit={submit}>
      <div className="create-intro">
        <h1>Pick a layout.</h1>
        <p>You each decorate your own copy after the photos.</p>
      </div>
      <div className="preview" aria-hidden="true">
        <Sheet theme={FIRST_THEME} layout={layout} />
      </div>
      <div className="create-choices">
        <Choice
          legend="Layout"
          name="layout"
          options={LAYOUTS}
          value={layout}
          onChange={setLayout}
          swatch={(id) => <i className={`mini layout-${id}`}>{Array.from({ length: LAYOUTS.find((l) => l.id === id)!.frames }, (_, i) => <b key={i} />)}</i>}
        />
        <div className="create-submit">
          <button type="submit" className="button red" disabled={busy || !ready}>Open the booth <Icon name="arrow" /></button>
          {failed && <p className="error" role="alert"><Icon name="alert" />{failed}</p>}
        </div>
      </div>
    </form>
  );
}
