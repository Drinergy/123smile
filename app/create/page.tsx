import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/art";
import { CreateForm } from "@/components/CreateForm";

export const metadata: Metadata = { title: "Create a booth" };

export default function Create() {
  return (
    <div className="page">
      <header className="bar">
        <Link href="/" aria-label="1 2 3 SMILE! home"><Logo /></Link>
        <Link href="/join" className="text-link">Join a booth</Link>
      </header>
      <main><CreateForm /></main>
    </div>
  );
}
