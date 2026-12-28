import type { Metadata } from "next";
import Link from "next/link";
import { Logo, Paper } from "@/components/art";
import { JoinForm } from "@/components/JoinForm";

export const metadata: Metadata = { title: "Join a booth" };

export default function Join() {
  return (
    <div className="page">
      <header className="bar">
        <Link href="/" aria-label="1 2 3 SMILE! home"><Logo /></Link>
        <Link href="/create" className="text-link">Create a booth</Link>
      </header>
      <main className="join">
        <div>
          <h1>They&rsquo;re waiting for you.</h1>
          <p>Paste the link you were sent, or type the code from it.</p>
          <JoinForm primary />
        </div>
        <div className="join-art" aria-hidden="true">
          <div className="split">
            <div className="half"><Paper look={2} mood="laugh" lean={8} /></div>
            <div className="half vacant"><span>you!</span></div>
          </div>
        </div>
      </main>
    </div>
  );
}
