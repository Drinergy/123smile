"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FIRST_THEME, LAYOUTS, type LayoutId } from "@/lib/booth";
import { createBooth } from "@/lib/room";
import { Icon, Sheet } from "./art";
import { Choice } from "./Choice";

export function CreateForm() {
  const router = useRouter();
  const [layout, setLayout] = useState<LayoutId>("strip");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      router.push(`/b/${await createBooth(layout)}`);
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <form className="create" onSubmit={submit}>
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
          <button type="submit" className="button red" disabled={busy}>Open the booth <Icon name="arrow" /></button>
          {failed && <p className="error" role="alert"><Icon name="alert" />We couldn&rsquo;t open a booth. Check your connection, then try again.</p>}
        </div>
      </div>
    </form>
  );
}
