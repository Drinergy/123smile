import { type CSSProperties, type ReactNode } from "react";
import type { LayoutId, Printed, ThemeId } from "@/lib/booth";
import { framesOf, paperOf, THEMES } from "@/lib/booth";

type Mood = "smile" | "kiss" | "wink" | "laugh";
const INK = "#1f1f1f";

const LOOKS = [
  { skin: "#ecc4a3", shade: "#dba783", hair: INK, top: "#e65d48", wall: "#a9b8aa" },
  { skin: "#a26b48", shade: "#85543a", hair: "#33231d", top: "#f5f0e7", wall: "#e65d48" },
  { skin: "#dba67f", shade: "#c48b63", hair: "#8a3f27", top: INK, wall: "#d9b98b" },
  { skin: "#ecc4a3", shade: "#dba783", hair: "#6f8273", top: "#6f8273", wall: "#f3c6b6" },
  { skin: "#e3b492", shade: "#cc9672", hair: "#f5f0e7", top: "#a9b8aa", wall: "#494643" },
  { skin: "#6e4531", shade: "#573424", hair: INK, top: "#d9b98b", wall: "#e9ddc9" },
];

const BACK_HAIR = [
  <path key="0" d="M25 82C18 60 20 15 50 15s32 45 25 67c-4 4-11 3-14 0H39c-3 3-10 4-14 0Z" />,
  <path key="1" d="M31 57c-9 1-13-8-8-14-6-6-2-16 6-16 0-9 11-13 17-8 6-7 18-4 20 4 9-1 14 9 9 16 6 6 1 17-7 17Z" />,
  <g key="2"><circle cx="57" cy="12" r="10" /><path d="M29 52C25 26 35 16 50 16s25 10 21 36Z" /></g>,
  <path key="3" d="M18 125C14 62 22 13 50 13s36 49 32 112Z" />,
  <path key="4" d="M29 50c-5-22 6-32 21-32s26 10 21 32Z" />,
  <path key="5" d="M30 46 31 20c8-6 30-6 38 0l1 26Z" />,
];

const FRINGE = [
  <path key="0" d="M30 48c-2-20 7-29 20-29s22 9 20 29c-3-6-5-9-8-11-9 2-19 1-24 0-3 2-6 6-8 11Z" />,
  <path key="1" d="M31 44c-4-15 5-23 19-23s23 8 19 23c-3-4-4-8-9-8-3 3-8 3-10-1-3 4-7 4-10 1-5 0-6 4-9 8Z" />,
  <path key="2" d="M30 47c0-18 7-27 20-27 14 0 20 9 20 27-4-7-12-10-17-19-4 8-17 11-23 19Z" />,
  null,
  <path key="4" d="M30 45c-1-17 7-24 20-24 14 0 21 7 20 24-3-4-3-9-6-12-9 0-20-1-26-5-4 5-5 11-8 17Z" />,
  <path key="5" d="M31 41c-1-14 6-19 19-19s20 5 19 19c-2-4-3-7-5-8H36c-2 1-3 4-5 8Z" />,
];

function Face({ mood, ink = INK }: { mood: Mood; ink?: string }) {
  const line = { fill: "none", stroke: ink, strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <>
      {mood === "laugh" ? (
        <path {...line} d="M37.5 47.500q4-5 8 0M54.500 47.500q4-5 8 0" />
      ) : (
        <>
          <circle cx="41.500" cy="46.500" r="2.100" fill={ink} />
          {mood === "wink" ? <path {...line} d="M54.500 47.500q4-4 8 0" /> : <circle cx="58.500" cy="46.500" r="2.100" fill={ink} />}
        </>
      )}
      <path {...line} strokeWidth={1.5} d="M50 48.500l-1.800 5h2.600" />
      <g fill="#e65d48" opacity=".45"><circle cx="36.500" cy="54" r="3.200" /><circle cx="63.500" cy="54" r="3.200" /></g>
      {mood === "kiss" && <path {...line} stroke="#b8351f" strokeWidth={2.4} d="M48 56.5c5-.8 5 3.300 1.200 3.500 4.300.2 4 4.300-1 3.800" />}
      {(mood === "smile" || mood === "wink") && <path {...line} d="M43 58q7 7 14 0" />}
      {mood === "laugh" && <><path fill={ink} d="M42 56.500h16c0 6-3 10-8 10s-8-4-8-10Z" /><path fill="#fff" d="M43.500 56.500h13v2.300h-13z" /></>}
    </>
  );
}

type PaperProps = { look: number; mood?: Mood; lean?: number; x?: number; y?: number; zoom?: number; peace?: boolean };

/** Cut-paper stand-in for someone whose camera is off. */
export function Paper({ look, mood = "smile", lean = 0, x = 0, y = 0, zoom = 1, peace }: PaperProps) {
  const n = look % LOOKS.length;
  const c = LOOKS[n];
  return (
    <svg className="paper" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="100" height="100" fill={c.wall} />
      {n % 3 === 0 && <circle cx="27" cy="25" r="15" fill="#f5f0e7" opacity=".55" />}
      {n % 3 === 1 && <path d="M62 60V32a15 15 0 0 1 30 0v28Z" fill={INK} opacity=".16" />}
      {n % 3 === 2 && <path d="M8 0h9v100H8zM26 0h9v100h-9z" fill="#f5f0e7" opacity=".4" />}
      <g transform={`translate(${lean * 0.7 + x} ${4 + y}) rotate(${lean} 50 90) translate(50 90) scale(${zoom}) translate(-50 -90)`}>
        <g fill={c.hair}>{BACK_HAIR[n]}</g>
        <path fill={c.top} d="M4 125c1-31 17-43 35-46h22c18 3 34 15 35 46Z" />
        {n !== 3 && <path fill={c.shade} d="M41 62h18v17c-2 7-16 7-18 0Z" />}
        {n === 3 && <path fill="#5d7062" d="M27 66c10 14 36 14 46 0 3 12-1 20-9 24-12 2-30-2-37-24Z" />}
        {n !== 3 && <g fill={c.shade}><circle cx="30.500" cy="50" r="4" /><circle cx="69.500" cy="50" r="4" /></g>}
        <path fill={c.skin} d="M31 42c0-14 8-21 19-21s19 7 19 21c0 18-7 30-19 30S31 60 31 42Z" />
        {n === 3 && <path fill={c.hair} d="M30 46c-2-18 7-28 20-28s22 10 20 28c-2-11-9-17-20-17s-18 6-20 17Z" />}
        <g fill={c.hair}>{FRINGE[n]}</g>
        <Face mood={mood} ink={n === 5 ? "#160d09" : INK} />
        {n === 4 && <g fill="none" stroke={INK} strokeWidth="1.600"><circle cx="41.500" cy="46.500" r="6.500" /><circle cx="58.500" cy="46.500" r="6.500" /><path d="M48 46q2-2 4 0" /></g>}
      </g>
      {peace && (
        <g transform={lean < 0 ? "translate(73 84) scale(-1 1) rotate(-8)" : "translate(30 84) rotate(-8)"}>
          <path fill={c.skin} d="M-7 6h13l2 20H-9Z" />
          <path fill="none" stroke={c.skin} strokeWidth="6.400" strokeLinecap="round" d="M-4.500-6-10-25M3-7 6-27" />
          <rect x="-9" y="-9" width="17" height="19" rx="6.500" fill={c.skin} />
          <path fill="none" stroke={c.shade} strokeWidth="1.500" strokeLinecap="round" d="M-1-7.500v3.500M2-3.500q4-1.500 5.500 1M2 1q4-1.500 5.500 1" />
          <path fill="none" stroke={c.shade} strokeWidth="4.600" strokeLinecap="round" d="M-7 4Q-2 5.500 2-.5" />
        </g>
      )}
    </svg>
  );
}

const POSES = [
  { you: { mood: "kiss", lean: 12 }, friend: { mood: "laugh", lean: -7, y: 3 } },
  { you: { mood: "wink", lean: 5, zoom: 1.32, y: 14 }, friend: { mood: "kiss", lean: -15, y: 20 } },
  { you: { mood: "laugh", lean: -9, x: 4 }, friend: { mood: "wink", lean: -6, zoom: 1.1, x: -2, peace: true } },
  { you: { mood: "smile", lean: 7, y: 24 }, friend: { mood: "laugh", lean: 8, zoom: 1.25, y: 10 } },
  { you: { mood: "wink", lean: 6, peace: true }, friend: { mood: "smile", lean: -16 } },
  { you: { mood: "laugh", lean: 15, zoom: 1.12 }, friend: { mood: "kiss", lean: -13, zoom: 1.05 } },
] as const;

/** One photo, up to four places. Anyone without a picture is a cut-paper person. `over` lies on top of each place. */
export function GroupFrame({ pose, people, over, children, ...data }: { pose: number; people: ReactNode[]; over?: ReactNode[]; children?: ReactNode; [data: `data-${string}`]: string | number | boolean | undefined }) {
  const p = POSES[pose % POSES.length];
  return (
    <div className={`split of-${people.length}`} {...data}>
      {people.map((picture, i) => <div key={i} className="half">{picture || <Paper look={i} {...(i % 2 ? p.friend : p.you)} />}{over?.[i]}</div>)}
      {children}
    </div>
  );
}

/** One photo, two places. `you` replaces the left half. */
export function SplitFrame({ pose, you, children }: { pose: number; you?: ReactNode; children?: ReactNode }) {
  return <GroupFrame pose={pose} people={[you, null]}>{children}</GroupFrame>;
}

/** Before anyone is in the photos. */
const NOBODY: Printed = { names: ["You", "Me"] };
/** How much room words take, in ordinary letters. Emoji and Chinese, Japanese and Korean letters are about twice as wide. */
const lettersIn = (words: string) => [...words].reduce((n, letter) => n + (letter > "\u2e7f" || /[MW]/.test(letter) ? 2 : /[mw]|\p{Lu}/u.test(letter) ? 1.5 : 1), 0);

/** The printed sheet: theme paper with a layout of frames. `frame` draws each photo. */
export function Sheet({ theme, layout, print = NOBODY, frame, children }: { theme: ThemeId; layout: LayoutId; print?: Printed; frame?: (n: number) => ReactNode; children?: ReactNode }) {
  const { top, base, side, gap, mount, columns, height } = paperOf(theme, layout);
  const cut = { "--top": top, "--base": base, "--side": side, "--gap": gap, "--mount": mount.map((n) => `${n}%`).join(" "), "--columns": columns, "--height": height } as CSSProperties;
  return (
    <div className={`sheet theme-${theme} layout-${layout}`} style={cut}>
      <div className="frames">{Array.from({ length: framesOf(layout) }, (_, i) => <div key={i} className="mount">{frame ? frame(i) : <SplitFrame pose={i} />}</div>)}</div>
      {THEMES.find((t) => t.id === theme)!.lines(print).map((line, i) => {
        const [side, words] = typeof line === "string" ? ["center", line] : Object.entries(line)[0];
        return <p key={i} className={`print-line line-${i + 1} ${side}`} style={{ "--n": lettersIn(words) } as CSSProperties}><span>{words}</span></p>;
      })}
      {children}
    </div>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 150 82" role="img" aria-label="1 2 3 SMILE!">
      <g strokeLinejoin="round" strokeWidth="2.500" fontWeight="700">
        <g fill="currentColor" stroke="currentColor" fontSize="40">
          <text x="10" y="37" transform="rotate(-5 10 37)">1</text>
          <text x="44" y="35">2</text>
          <text x="82" y="34" transform="rotate(4 82 34)">3</text>
        </g>
        <text className="logo-smile" fontSize="42" transform="translate(4 78) rotate(-5) skewX(-9)" textLength="138" lengthAdjust="spacingAndGlyphs">SMILE!</text>
      </g>
    </svg>
  );
}

const ICONS = {
  arrow: <path d="M4 12h15M13 6l6 6-6 6" />,
  camera: <><path d="M3 8.500h4l2-3h6l2 3h4v11H3Z" /><circle cx="12" cy="13.500" r="3.500" /></>,
  cameraOff: <><path d="M10 6h5v4.500l6-3.500v10M15 15v3H3V6h2" /><path d="m3 3 18 18" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500V21" /></>,
  micOff: <><path d="M9 9v2a3 3 0 0 0 4.500 2.600M15 11V6a3 3 0 0 0-5.700-1.300M5 11.500a7 7 0 0 0 11 5.700M19 11.500a7 7 0 0 1-.6 2.800M12 18.500V21" /><path d="m3 3 18 18" /></>,
  copy: <><path d="M9 9h11v11H9Z" /><path d="M15 9V4H4v11h5" /></>,
  minus: <path d="M5 12h14" />,
  plus: <path d="M5 12h14M12 5v14" />,
  turnLeft: <path d="M4 5v5h5M4.500 10A8 8 0 1 1 5 15.500" />,
  turnRight: <path d="M20 5v5h-5M19.500 10A8 8 0 1 0 19 15.500" />,
  photo: <><path d="M3 5h18v14H3Z" /><path d="m3 16 5-5 4 4 3-3 6 6" /></>,
  film: <><path d="M3 5h18v14H3Z" /><path d="m10 9 5 3-5 3Z" /></>,
  undo: <path d="M8 5 4 9l4 4M4 9h10.500a5.500 5.500 0 0 1 0 11H9" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  pen: <path d="m4 20 1-5L16 4l4 4L9 19ZM13.500 6.500l4 4" />,
  save: <path d="M12 4v11M7 10.500l5 5 5-5M5 20h14" />,
  check: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.500V13M12 16.400v.1" /></>,
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>;
}

/** Four sheets of paper meet over the frame like the ones in the corners of the page, then slide off the photo. */
export function Shutter() {
  return (
    <svg className="shutter" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M-20-20H64C69 6 66 32 50 48 34 64 6 66-20 58Z" />
      <path d="M120-20V62C96 72 68 70 54 56 40 42 42 8 47-20Z" />
      <path d="M120 120H38C32 94 40 66 58 52 76 38 102 40 120 46Z" />
      <path d="M-20 120V40C4 32 38 30 53 47 67 63 66 96 61 120Z" />
    </svg>
  );
}

/** Where each scrap lies behind the print, how far it flies, how much it turns, its size and its paper. */
const SCRAPS = [
  { at: [8, 16], fly: [-5.5, -2], turn: -70, size: 3.4, paper: "red", leaf: true },
  { at: [28, 5], fly: [-4, -2.6], turn: 60, size: 1.5, paper: "beige" },
  { at: [55, 5], fly: [1, -2.8], turn: -40, size: 2.8, paper: "sage", leaf: true },
  { at: [85, 8], fly: [5, -2.2], turn: 80, size: 3.2, paper: "gold", leaf: true },
  { at: [94, 24], fly: [6, -2], turn: -90, size: 1.6, paper: "red" },
  { at: [5, 44], fly: [-5.5, -2.5], turn: 100, size: 1.7, paper: "gold" },
  { at: [92, 52], fly: [6.5, -3], turn: 50, size: 2.8, paper: "ink", leaf: true },
  { at: [6, 70], fly: [-5, -3.5], turn: -55, size: 2.8, paper: "ink", leaf: true },
  { at: [94, 78], fly: [5, -3.5], turn: -80, size: 1.5, paper: "sage" },
];

/** Offcuts that fly out from behind a fresh print and drop off the table. */
export function Scraps() {
  return (
    <span className="scraps" aria-hidden="true">
      {SCRAPS.map(({ at, fly, turn, size, paper, leaf }, n) => (
        <svg
          key={n}
          viewBox="-32 -32 64 64"
          className={leaf ? `leaf ${paper}` : paper}
          style={{ left: `${at[0]}%`, top: `${at[1]}%`, width: `${size}rem`, "--x": `${fly[0]}rem`, "--y": `${fly[1]}rem`, "--turn": `${turn}deg`, animationDelay: `${0.4 + n * 0.03}s` } as CSSProperties}
        >
          <path d={leaf ? "M0 26V-26M0 14-15 0M0 14 15 0M0-3-13-16M0-3 13-16" : "M-26 12C-30-8-14-28 8-26 26-24 32-6 24 10 14 26-20 30-26 12Z"} />
        </svg>
      ))}
    </span>
  );
}

export function Ticks() {
  return <svg className="ticks" viewBox="0 0 60 50" aria-hidden="true"><path pathLength="1" d="M9 27 4 8M26 26 32 5M40 33 56 20" /></svg>;
}

/** Fills the page while a booth is opened or found. The same on both pages, so moving between them doesn't show. */
export function Opening() {
  return (
    <div className="opening" role="status">
      <div className="opening-print" aria-hidden="true"><Sheet theme="studio" layout="strip" /></div>
      <h1>Getting your booth ready.</h1>
      <p>This only takes a moment.</p>
    </div>
  );
}
