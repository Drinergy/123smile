import type { Metadata } from "next";
import { BoothRoom } from "@/components/BoothRoom";

export const metadata: Metadata = { title: "Your booth", robots: { index: false } };

export default async function BoothPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <BoothRoom code={code.toUpperCase()} />;
}
