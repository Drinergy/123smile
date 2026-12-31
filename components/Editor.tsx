"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { paperOf, THEMES, type Booth, type Printed, type ThemeId } from "@/lib/booth";
import { develop } from "@/lib/darkroom";
import { carry, edgeOf, fitWords, INKS, LOOKS, settle, type Design, type Ink, type Item, type LookId } from "@/lib/design";
import { GroupFrame, Icon, Sheet, Ticks } from "./art";
import { Choice } from "./Choice";
import { StickerArt, STICKERS } from "./stickers";

const nameOf = (item: Item) => (item.kind === "text" ? `“${item.words}”` : STICKERS[item.art].label);

const placeStyle = (item: Item) =>
  ({
    left: `${item.x}cqi`,
    top: `calc((var(--top) + ${item.y}) * 1cqi)`,
    rotate: `${item.turn}deg`,
    ...(item.kind === "text" ? { fontSize: `${item.size}cqi`, color: item.ink, WebkitTextStrokeColor: edgeOf(item.ink) } : { width: `${item.size}cqi` }),
  }) as CSSProperties;

const inside = (item: Item) => (item.kind === "text" ? item.words : <StickerArt art={item.art} />);

/** What each canvas on the page shows, so it is only painted again when that changes. */
const painted = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** One photo with its filter. The untouched photo shows until the filtered one is ready. */
function FilteredFrame({ look, at, small, pose, people }: { look: LookId; at?: number; small?: boolean; pose: number; people: ReactNode[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // After every render: what is in the photo may have changed, and an unchanged one is kept by `develop`.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let late = false;
    develop(el.parentElement!).then((made) => {
      const width = Math.min(made.width, Math.ceil(el.offsetWidth * devicePixelRatio));
      if (late || (painted.get(el) === made && el.width === width)) return; // Photos differ in size between frames.
      painted.set(el, made);
      el.width = width;
      el.height = el.width * 0.75;
      el.getContext("2d")!.drawImage(made, 0, 0, el.width, el.height);
    }, (error) => console.warn(error));
    return () => void (late = true);
  });
  if (look === "plain") return <GroupFrame pose={pose} people={people} />;
  return <GroupFrame pose={pose} people={people} data-look={look} data-pose={pose} data-at={at} data-small={small || undefined}><canvas ref={canvas} className="filtered" width={0} height={0} /></GroupFrame>;
}

/** The person's own version of the print. The saved file is drawn from this. */
export function DecoratedSheet({ design, layout, print, photos, children, above }: { design: Design; layout: Booth["layout"]; print: Printed; photos: (frame: number) => ReactNode[]; children?: ReactNode; above?: ReactNode }) {
  return (
    <Sheet theme={design.theme} layout={layout} print={print} frame={(n) => <FilteredFrame look={design.look} at={print.at} pose={n} people={photos(n)} />}>
      <div className="placed-layer">
        {children ?? design.items.map((item) => <span key={item.id} className={`placed ${item.kind}`} style={placeStyle(item)}>{inside(item)}</span>)}
      </div>
      {above}
    </Sheet>
  );
}

/** How wide lettering is, as a share of its size. Measured small, because small emoji are the widest for their size. */
function widthOf(words: string) {
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `700 10px ${getComputedStyle(document.documentElement).getPropertyValue("--hand")}, cursive`;
  return ctx.measureText(words).width / 10;
}

const TABS = ["Frames", "Stickers", "Text", "Filters"] as const;
type Tab = (typeof TABS)[number];
const STEP = 2;

/** Where an item would be if the frame had room for it, for when one that does is back. */
export type Low = WeakMap<Item, Item>;
type EditorProps = { booth: Booth; print: Printed; photos: (frame: number) => ReactNode[]; design: Design; onChange: (design: Design) => void; onDone: () => void; mic: ReactNode; low: Low };

export function Editor({ booth, print, photos, design, onChange, onDone, mic, low }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const asking = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const grab = useRef<{ by: Element; pointer: number; to: (x: number, y: number) => Partial<Item> } | null>(null);
  const typing = useRef<{ id: number; size: number }>(undefined); // The text whose undo step is already taken, and its size before that.
  const [tab, setTab] = useState<Tab>("Frames");
  const [past, setPast] = useState<Design[]>([]);
  const [picked, setPicked] = useState<number>();
  const [draft, setDraft] = useState("");
  const [ink, setInk] = useState<Ink>("#fffdf9");
  const [blank, setBlank] = useState<string>(); // The field, while it has no words. The print never holds empty text.
  const [said, setSaid] = useState("");
  const selected = design.items.find((item) => item.id === picked);
  const text = selected?.kind === "text" ? selected : undefined;

  useEffect(() => {
    if (dialog.current!.open) return;
    dialog.current!.showModal();
    title.current!.focus();
  }, []);

  const sheet = () => stage.current!.querySelector(".sheet")!.getBoundingClientRect();
  const paper = paperOf(design.theme, booth.layout);
  /** Changes the frame and keeps everything on the same faces. */
  const wear = (theme: ThemeId) => {
    const next = paperOf(theme, booth.layout);
    const items = design.items.map((item) => {
      const wanted = carry(low.get(item) ?? item, paper, next);
      const got = settle(wanted.kind === "text" ? { ...wanted, size: fitWords(widthOf(wanted.words), wanted.size) } : wanted, next);
      low.set(got, wanted);
      return got;
    });
    remember();
    onChange({ ...design, theme, items });
  };

  // A repeated message is only read out if it differs.
  const say = (words: string) => setSaid((last) => (last === words ? `${words}\u00a0` : words));
  const remember = () => {
    typing.current = undefined;
    setPast((all) => [...all, design]);
  };
  const focusTab = () => dialog.current!.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!.focus();
  const pick = (item?: Item) => {
    if (blank !== undefined && text) remove(text);
    setPicked(item?.id);
    if (item?.kind === "text") setTab("Text");
  };
  const open = (next: Tab) => {
    setTab(next);
    if (next === "Frames" || next === "Filters") pick(); // Nothing in the way while you judge the whole print.
  };
  const edit = (id: number, patch: Partial<Item>) => {
    onChange({ ...design, items: design.items.map((item) => (item.id === id ? settle({ ...item, ...patch } as Item, paper) : item)) });
  };
  const change = (id: number, patch: Partial<Item>, words: string) => {
    remember();
    edit(id, patch);
    say(words);
  };
  const add = (made: { kind: "sticker"; art: string } | { kind: "text"; words: string; ink: Ink }) => {
    // Land on the photo nearest the middle of what is on screen, a little apart from the last one.
    const onScreen = sheet();
    const view = stage.current!.getBoundingClientRect();
    const middle = (Math.max(onScreen.top, view.top) + Math.min(onScreen.bottom, view.bottom)) / 2;
    const [photo] = [...stage.current!.querySelectorAll(".split")]
      .map((split) => split.getBoundingClientRect())
      .map((box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 }))
      .sort((a, b) => Math.abs(a.y - middle) - Math.abs(b.y - middle));
    const id = Math.max(0, ...design.items.map((item) => item.id)) + 1;
    const nudge = ((id % 5) - 2) * 3;
    const item = { ...made, id, x: (made.kind === "text" ? 50 : ((photo.x - onScreen.left) / onScreen.width) * 100) + nudge, y: ((photo.y - onScreen.top) / onScreen.width) * 100 - paper.top + nudge, size: made.kind === "text" ? fitWords(widthOf(made.words), 12) : 26, turn: made.kind === "text" ? -4 : 0 } as Item;
    remember();
    onChange({ ...design, items: [...design.items, settle(item, paper)] });
    setPicked(id);
    say(`${nameOf(item)} added`);
  };
  const remove = (item: Item) => {
    if (typing.current?.id !== item.id) remember();
    typing.current = undefined;
    onChange({ ...design, items: design.items.filter((other) => other !== item) });
    setPicked(undefined);
    setBlank(undefined);
    say(`${nameOf(item)} removed`);
  };
  const undo = () => {
    typing.current = undefined;
    setBlank(undefined);
    const last = past.at(-1)!;
    onChange(last);
    setPast(past.slice(0, -1));
    // Whatever had focus may be about to go: the item itself, or this button once there is nothing left to undo.
    const stays = document.activeElement?.matches(".placed") ? last.items.some((item) => item.id === picked) : past.length > 1;
    if (!stays) focusTab();
    say("Undone");
  };

  /** Puts the print back to how it was when the editor opened. */
  const discard = () => {
    asking.current!.close(); // First, or the browser can't give the focus back to the button behind the editor.
    onChange(past[0]);
    dialog.current!.close();
  };

  const hold = (event: PointerEvent, item: Item, to: (x: number, y: number) => Partial<Item>) => {
    // One finger at a time, or the item jumps between them.
    if (event.button !== 0 || grab.current?.by.isConnected) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    pick(item);
    grab.current = { by: event.currentTarget, pointer: event.pointerId, to };
  };
  const drag = (event: PointerEvent, item: Item) => {
    if (grab.current?.pointer !== event.pointerId) return;
    if (!event.currentTarget.hasAttribute("data-moving")) {
      event.currentTarget.setAttribute("data-moving", "");
      remember();
    }
    edit(item.id, grab.current.to(event.clientX, event.clientY));
  };
  const drop = (event: PointerEvent) => {
    if (grab.current?.pointer !== event.pointerId) return;
    grab.current = null;
    event.currentTarget.removeAttribute("data-moving");
  };
  const holdItem = (event: PointerEvent, item: Item) => {
    const { width } = sheet();
    const { clientX, clientY } = event;
    hold(event, item, (x, y) => ({ x: item.x + ((x - clientX) / width) * 100, y: item.y + ((y - clientY) / width) * 100 }));
  };
  const holdHandle = (event: PointerEvent, item: Item) => {
    const { left, top, width } = sheet();
    const x0 = left + (item.x / 100) * width;
    const y0 = top + ((paper.top + item.y) / 100) * width;
    const from = Math.hypot(event.clientX - x0, event.clientY - y0);
    const angle = Math.atan2(event.clientY - y0, event.clientX - x0);
    hold(event, item, (x, y) => ({
      size: (item.size * Math.hypot(x - x0, y - y0)) / from,
      turn: item.turn + ((Math.atan2(y - y0, x - x0) - angle) * 180) / Math.PI,
    }));
  };
  /** On the print, moves the picked item without dragging. Beside it, lets go. */
  const tapPaper = (event: MouseEvent) => {
    const on = event.target as Element;
    if (!selected || on.closest(".placed, .grip")) return;
    if (!on.closest(".sheet")) return pick();
    const { left, top, width } = sheet();
    change(selected.id, { x: ((event.clientX - left) / width) * 100, y: ((event.clientY - top) / width) * 100 - paper.top }, `${nameOf(selected)} moved`);
  };
  const tools = selected && [
    { icon: "minus", label: "Smaller", keys: ["-"], patch: { size: selected.size * 0.85 } },
    { icon: "plus", label: "Bigger", keys: ["+", "="], patch: { size: selected.size * 1.18 } },
    { icon: "turnLeft", label: "Turn left", keys: ["["], patch: { turn: selected.turn - 15 } },
    { icon: "turnRight", label: "Turn right", keys: ["]"], patch: { turn: selected.turn + 15 } },
  ] as const;
  const press = (event: KeyboardEvent, item: Item) => {
    const moves: Record<string, [Partial<Item>, string]> = {
      ArrowLeft: [{ x: item.x - STEP }, "left"],
      ArrowRight: [{ x: item.x + STEP }, "right"],
      ArrowUp: [{ y: item.y - STEP }, "up"],
      ArrowDown: [{ y: item.y + STEP }, "down"],
    };
    const move = moves[event.key];
    const tool = tools?.find(({ keys }) => (keys as readonly string[]).includes(event.key));
    if (move) change(item.id, move[0], `Moved ${move[1]}`);
    else if (tool && selected === item) change(item.id, tool.patch, tool.label);
    else if (event.key === "Delete" || event.key === "Backspace") {
      remove(item);
      focusTab();
    } else return;
    event.preventDefault();
  };
  const pressUndo = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "z" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
    if ((event.target as Element).matches("#words")) return; // Typing has the browser's own undo.
    event.preventDefault();
    if (past.length) undo();
  };
  const pressTab = (event: KeyboardEvent) => {
    const to = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!to) return;
    event.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + to + TABS.length) % TABS.length];
    open(next);
    document.getElementById(`tab-${next}`)!.focus();
  };

  const panels: Record<Tab, ReactNode> = {
    Frames: (
      <Choice legend="Frame" name="theme" options={THEMES} value={design.theme} onChange={wear} swatch={(id: ThemeId) => <i className="tiny" aria-hidden="true"><Sheet theme={id} layout="one" print={print} frame={() => <GroupFrame pose={0} people={photos(0)} />} /></i>} />
    ),
    Stickers: (
      <div className="tray" onKeyDown={(event) => selected && press(event, selected)}>
        {Object.entries(STICKERS).map(([art, { label }]) => (
          <button key={art} type="button" aria-label={`Add ${label.toLowerCase()}`} onClick={() => add({ kind: "sticker", art })}><StickerArt art={art} /></button>
        ))}
      </div>
    ),
    Text: (
      <form
        className="lettering"
        onSubmit={(event) => {
          event.preventDefault();
          if (text) return pick();
          if (!draft.trim()) return event.currentTarget.querySelector("input")!.focus();
          add({ kind: "text", words: draft.trim(), ink });
          setDraft("");
        }}
      >
        <label htmlFor="words">{text ? "Change your text" : "Write something"}</label>
        <div className="join-row">
        <input
          id="words"
          maxLength={40}
          autoComplete="off"
          enterKeyHint="done"
          value={text ? (blank ?? text.words) : draft}
          onChange={(event) => {
            const words = event.target.value;
            if (!text) return setDraft(words);
            if (!words.trim()) return setBlank(words);
            const { size } = typing.current?.id === text.id ? typing.current : text;
            if (typing.current?.id !== text.id) remember();
            typing.current = { id: text.id, size };
            setBlank(undefined);
            edit(text.id, { words, size: fitWords(widthOf(words), size) });
          }}
          onBlur={() => {
            if (text && blank !== undefined) remove(text);
            typing.current = undefined;
          }}
        />
        <button type="submit" className="button dark">{text ? "OK" : "Add"}</button>
        </div>
        <Choice
          legend="Color"
          name="ink"
          options={INKS}
          value={text ? text.ink : ink}
          onChange={(next) => (setInk(next), text && change(text.id, { ink: next }, "Color changed"))}
          swatch={(id) => <i className="dot" style={{ background: id }} />}
        />
      </form>
    ),
    Filters: (
      <>
        <Choice
          legend="Filter"
          name="look"
          options={LOOKS}
          value={design.look}
          onChange={(look: LookId) => (remember(), onChange({ ...design, look }))}
          swatch={(id) => <i className="look" aria-hidden="true"><FilteredFrame small look={id} at={print.at} pose={0} people={photos(0)} /></i>}
        />
        {design.theme === "frontpage" && <p>Front page always prints in black and white, so filters lose their color on it.</p>}
      </>
    ),
  };

  const grips = selected && (
    <div className="grips" aria-hidden="true">
      <div className={`placed picked ${selected.kind}`} style={placeStyle(selected)}>
        {inside(selected)}
        <span className="grip" onPointerDown={(event) => holdHandle(event, selected)} onPointerMove={(event) => drag(event, selected)} onLostPointerCapture={drop} />
      </div>
    </div>
  );

  return (
    <>
      <dialog ref={dialog} className="editor" aria-labelledby="editor-title" onClose={onDone} onKeyDown={pressUndo}>
        <div className="stage" ref={stage} onClick={tapPaper}>
          <div className={`bench layout-${booth.layout}`} style={{ "--height": paper.height } as CSSProperties}>
            <DecoratedSheet design={design} layout={booth.layout} print={print} photos={photos} above={grips}>
              {design.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`placed ${item.kind}`}
                  style={placeStyle(item)}
                  aria-label={`${nameOf(item)}. Arrow keys move it.`}
                  aria-pressed={item === selected}
                  onFocus={() => item !== selected && pick(item)}
                  onClick={(event) => event.currentTarget.focus()} // Safari doesn't by itself.
                  onPointerDown={(event) => holdItem(event, item)}
                  onPointerMove={(event) => drag(event, item)}
                  onLostPointerCapture={drop}
                  onKeyDown={(event) => press(event, item)}
                >
                  {inside(item)}
                </button>
              ))}
            </DecoratedSheet>
            <Ticks />
          </div>
        </div>
        {mic && <div className="editor-mic">{mic}</div>}
        <div className="tools" onKeyDown={(event) => selected && press(event, selected)}>
          {selected && tools ? (
            <>
              {tools.map(({ icon, label, keys, patch }) => (
                <button key={label} type="button" aria-label={label} title={`${label} (${keys[0]})`} onClick={() => change(selected.id, patch, label)}><Icon name={icon} /></button>
              ))}
              <button type="button" aria-label={`Remove ${nameOf(selected)}`} title="Remove (Delete)" onClick={() => (remove(selected), focusTab())}><Icon name="trash" /></button>
              <p>Drag it, or tap where you want it.</p>
            </>
          ) : (
            design.items.length > 0 && (tab === "Stickers" || tab === "Text") && <p>Tap a sticker or your text to change it.</p>
          )}
        </div>
        <div className="editor-panel">
          <header>
            <h2 id="editor-title" ref={title} tabIndex={-1}>Make it yours.</h2>
            <button type="button" className="button line" onClick={() => (past.length ? asking.current!.showModal() : dialog.current!.close())}>Cancel</button>
            <button type="button" className="undo" title="Undo (Ctrl+Z or ⌘Z)" disabled={!past.length} onClick={undo}><Icon name="undo" /> Undo</button>
            <button type="button" className="button red" onClick={() => dialog.current!.close()}>Done</button>
          </header>
          <div className="tabs" role="tablist" aria-label="Decorations" onKeyDown={pressTab}>
            {TABS.map((name) => (
              <button key={name} type="button" role="tab" id={`tab-${name}`} aria-selected={name === tab} tabIndex={name === tab ? 0 : -1} onClick={() => open(name)}>{name}</button>
            ))}
          </div>
          <div className="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>{panels[tab]}</div>
        </div>
        <p className="sr-only" aria-live="polite">{said}</p>
      </dialog>
      {/* Beside the editor, not in it: React would take this one closing for the editor closing. */}
      <dialog ref={asking} className="ask" aria-labelledby="discard-title" aria-describedby="discard-why">
        <h2 id="discard-title">Discard your changes?</h2>
        <p id="discard-why">Your photos go back to how they looked when you opened this.</p>
        {/* The safe choice comes first, so it gets the focus. */}
        <form method="dialog" className="actions">
          <button className="button dark">Keep decorating</button>
          <button className="button line" onClick={discard}>Discard</button>
        </form>
      </dialog>
    </>
  );
}
