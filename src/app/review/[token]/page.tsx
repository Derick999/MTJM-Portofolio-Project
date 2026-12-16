import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PinForm, ReviewApp } from "@/components/review/ReviewApp";
import { findToken, isUnlocked, loadReviewProjects, pinCookieName, serviceClient } from "@/lib/review/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Review foto", robots: { index: false, follow: false }, referrer: "no-referrer" };

const Message = ({ title, text }: { title: string; text: string }) => (
  <div className="mx-auto max-w-sm px-4 py-16 text-center">
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="mt-2 text-sm text-muted">{text}</p>
  </div>
);

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = serviceClient();
  if (!sb) return <Message title="Belum tersedia" text="Fitur review belum dikonfigurasi di server." />;
  const row = await findToken(sb, token);
  if (!row) return <Message title="Tautan tidak berlaku" text="Tautan ini salah, sudah kedaluwarsa, atau dicabut. Minta tautan baru ke admin." />;
  // data proyek baru dimuat setelah PIN benar
  if (!isUnlocked(row, (await cookies()).get(pinCookieName(row))?.value)) return <PinForm token={token} />;
  return <ReviewApp token={token} autoPublish={row.auto_publish} initial={await loadReviewProjects(sb, row)} />;
}
