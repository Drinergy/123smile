"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { THEMES, type Booth, type Printed, type ThemeId } from "@/lib/booth";
import { edgeOf, fitWords, INKS, LOOKS, lookOf, settle, type Design, type Ink, type Item, type LookId } from "@/lib/design";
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

/** The person's own version of the print. The saved file is drawn from this. */
export function DecoratedSheet({ design, layout, print, photos, children, above }: { design: Design; layout: Booth["layout"]; print: Printed; photos: (frame: number) => ReactNode[]; children?: ReactNode; above?: ReactNode }) {
  return (
    <Sheet theme={design.theme} layout={layout} print={print} frame={(n) => <GroupFrame pose={n} people={photos(n)} look={design.look} />}>
      <div className="placed-layer">
        {children ?? design.items.map((item) => <span key={item.id} className={`placed ${item.kind}`} style={placeStyle(item)}>{inside(item)}</span>)}
      </div>
      {above}
    </Sheet>
  );
}

/** The filters the page uses. Render once. */
export function LookFilters() {
  return (
    <svg className="look-filters" aria-hidden="true">
      {LOOKS.map(({ id }) => {
        const look = lookOf(id);
        return look && (
          <filter key={id} id={`look-${id}`} colorInterpolationFilters="sRGB">
            <feColorMatrix values={[...look.matrix.map(([r, g, b, add]) => [r, g, b, 0, add].join(" ")), "0 0 0 1 0"].join(" ")} />
            <feComponentTransfer>
              <feFuncR type="table" tableValues={look.curves[0].join(" ")} />
              <feFuncG type="table" tableValues={look.curves[1].join(" ")} />
              <feFuncB type="table" tableValues={look.curves[2].join(" ")} />
            </feComponentTransfer>
          </filter>
        );
      })}
    </svg>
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

/** What a short frame pushed up, for when a tall one is back. */
export type Low = Map<number, { wanted: number; got: number }>;
type EditorProps = { booth: Booth; print: Printed; photos: (frame: number) => ReactNode[]; design: Design; onChange: (design: Design) => void; onDone: () => void; mic: ReactNode; low: Low };

export function Editor({ booth, print, photos, design, onChange, onDone, mic, low }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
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
  /** Where the photos start and how tall the sheet is, in the units items use. */
  const paperSize = () => {
    const { width, height } = sheet();
    return { top: Number(getComputedStyle(stage.current!.querySelector(".sheet")!).getPropertyValue("--top")), height: (height / width) * 100 };
  };
  // Frames differ in height, so what was low on a tall one could be off the end of a short one.
  useEffect(() => {
    const size = paperSize();
    const items = design.items.map((item) => {
      const was = low.get(item.id);
      const wanted = was?.got === item.y ? was.wanted : item.y;
      const next = settle({ ...item, y: wanted }, size);
      low.set(item.id, { wanted, got: next.y });
      return next;
    });
    if (JSON.stringify(items) !== JSON.stringify(design.items)) onChange({ ...design, items });
  }, [design.theme]);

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
    const size = paperSize();
    onChange({ ...design, items: design.items.map((item) => (item.id === id ? settle({ ...item, ...patch } as Item, size) : item)) });
  };
  const change = (id: number, patch: Partial<Item>, words: string) => {
    remember();
    edit(id, patch);
    say(words);
  };
  const add = (made: { kind: "sticker"; art: string } | { kind: "text"; words: string; ink: Ink }) => {
    // Land on the photo nearest the middle of what is on screen, a little apart from the last one.
    const paper = sheet();
    const size = paperSize();
    const view = stage.current!.getBoundingClientRect();
    const middle = (Math.max(paper.top, view.top) + Math.min(paper.bottom, view.bottom)) / 2;
    const [photo] = [...stage.current!.querySelectorAll(".split")]
      .map((split) => split.getBoundingClientRect())
      .map((box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 }))
      .sort((a, b) => Math.abs(a.y - middle) - Math.abs(b.y - middle));
    const id = Math.max(0, ...design.items.map((item) => item.id)) + 1;
    const nudge = ((id % 5) - 2) * 3;
    const item = { ...made, id, x: (made.kind === "text" ? 50 : ((photo.x - paper.left) / paper.width) * 100) + nudge, y: ((photo.y - paper.top) / paper.width) * 100 - size.top + nudge, size: made.kind === "text" ? fitWords(widthOf(made.words), 12) : 26, turn: made.kind === "text" ? -4 : 0 } as Item;
    remember();
    onChange({ ...design, items: [...design.items, settle(item, size)] });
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
    const paper = sheet();
    const x0 = paper.left + (item.x / 100) * paper.width;
    const y0 = paper.top + ((paperSize().top + item.y) / 100) * paper.width;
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
    const paper = sheet();
    change(selected.id, { x: ((event.clientX - paper.left) / paper.width) * 100, y: ((event.clientY - paper.top) / paper.width) * 100 - paperSize().top }, `${nameOf(selected)} moved`);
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
      <Choice legend="Frame" name="theme" options={THEMES} value={design.theme} onChange={(theme) => (remember(), onChange({ ...design, theme }))} swatch={(id: ThemeId) => <i className="tiny" aria-hidden="true"><Sheet theme={id} layout="one" print={print} frame={() => <GroupFrame pose={0} people={photos(0)} />} /></i>} />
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
          swatch={(id) => <i className="look"><GroupFrame pose={0} people={photos(0)} look={id} /></i>}
        />
        {design.theme === "frontpage" && <p>Front page always prints in black and white, so filters only change its contrast.</p>}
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
    <dialog ref={dialog} className="editor" aria-labelledby="editor-title" onClose={onDone} onKeyDown={pressUndo}>
      <div className="stage" ref={stage} onClick={tapPaper}>
        <div className={`bench layout-${booth.layout} theme-${design.theme}`}>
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
  );
}
