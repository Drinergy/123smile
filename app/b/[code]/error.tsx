"use client";

import Link from "next/link";
import { Icon, Logo } from "@/components/art";

/** Photos live in this page's memory, so a reload would lose them. Drawing the page again doesn't. */
export default function BoothError({ reset }: { reset: () => void }) {
  return (
    <div className="page">
      <header className="bar"><Link href="/" aria-label="1 2 3 SMILE! home"><Logo /></Link></header>
      <main className="notice">
        <h1>The booth hiccuped.</h1>
        <p role="alert">Your photos are still here. Don&rsquo;t reload, just step back in.</p>
        <div className="actions"><button type="button" className="button red" onClick={reset}>Step back in <Icon name="arrow" /></button></div>
      </main>
    </div>
  );
}
