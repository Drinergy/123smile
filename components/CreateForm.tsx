"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FIRST_THEME, framesOf, LAYOUTS, type LayoutId } from "@/lib/booth";
import { createBooth } from "@/lib/room";
import { useReady } from "@/lib/useReady";
import { Icon, Opening, Sheet } from "./art";
import { Choice } from "./Choice";

/** The ones with a card of their own. Custom makes these and the rest. */
const CARDS = [...LAYOUTS.slice(0, 4), { id: "custom", label: "Custom" }] as const;
const ACROSS = [{ id: "1", label: "1" }, { id: "2", label: "2" }] as const;
const DOWN = [...ACROSS, { id: "3", label: "3" }, { id: "4", label: "4" }] as const;

export function CreateForm() {
  const router = useRouter();
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  const [card, setCard] = useState<LayoutId | "custom">("strip");
  const [across, setAcross] = useState<(typeof ACROSS)[number]["id"]>("1");
  const [down, setDown] = useState<(typeof DOWN)[number]["id"]>("4");
  const layout = card === "custom" ? LAYOUTS.find((l) => l.columns === +across && l.frames === +across * +down)!.id : card;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  // They may have picked one before the page was ready.
  useEffect(() => setCard(new FormData(form.current!).get("layout") as LayoutId | "custom"), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed("");
    const here = location.pathname;
    try {
      const code = await createBooth(layout);
      if (location.pathname === here) router.push(`/b/${code}`); // Not if they changed their mind and left.
    } catch (error) {
      setBusy(false);
      setFailed((error as { code?: string }).code === "P0429" ? "That’s a lot of booths from one place. Try again later." : "We couldn’t open a booth. Check your connection, then try again.");
    }
  }

  if (busy) return <Opening />;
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
          options={CARDS}
          value={card}
          onChange={setCard}
          swatch={(id) => (
            <i className={`mini layout-${id}`}>
              {Array.from({ length: id === "custom" ? 8 : framesOf(id) }, (_, i) => <b key={i} className={id === "custom" && (i % 2 >= +across || i >> 1 >= +down) ? "off" : undefined} />)}
            </i>
          )}
        />
        {card === "custom" && (
          <div className="custom">
            <Choice legend="Photos across" name="across" options={ACROSS} value={across} onChange={setAcross} />
            <Choice legend="Photos down" name="down" options={DOWN} value={down} onChange={setDown} />
          </div>
        )}
        <div className="create-submit">
          <button type="submit" className="button red" disabled={!ready} autoFocus={!!failed}>Open the booth <Icon name="arrow" /></button>
          {failed && <p className="error" role="alert"><Icon name="alert" />{failed}</p>}
        </div>
      </div>
    </form>
  );
}
