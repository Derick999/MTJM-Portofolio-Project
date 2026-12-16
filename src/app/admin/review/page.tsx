"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminGate } from "@/components/admin/AdminGate";
import { matchesAll, searchTokens } from "@/lib/admin-search";
import { adminListHref } from "@/lib/admin-list-url";
import { fetchProjects } from "@/lib/projects";
import { completeness, COMPLETENESS_LABEL, stageLabel, type Completeness, type ReviewPhoto, type Visibility } from "@/lib/review/shared";
import { getSupabase } from "@/lib/supabase";
import type { Project } from "@/lib/types";

interface Token {
  id: string;
  label: string;
  has_pin: boolean;
  project_ids: string[] | null;
  auto_publish: boolean;
  expires_at: string;
  state: "Aktif" | "Kedaluwarsa" | "Dicabut";
}
interface Overview {
  tokens: Token[];
  photos: (ReviewPhoto & { project: string })[];
  path?: string;
}

async function api(body: object): Promise<Overview> {
  const session = await getSupabase()!.auth.getSession();
  const res = await fetch("/api/admin/review", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.data.session?.access_token ?? ""}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Gagal. Coba lagi.");
  return data as Overview;
}

const VISIBILITY_LABEL: Record<Visibility, string> = { visible: "Ditampilkan", hidden: "Disembunyikan", undecided: "Belum diputuskan" };
const field = "mt-1 w-full rounded border border-line bg-surface-2 px-3 py-2.5 text-base";

function Summary({ projects }: { projects: Project[] }) {
  const rows = projects.map((p) => ({
    p,
    visibility: (p.owner_visibility ?? "undecided") as Visibility,
    state: completeness(p.photos.map((u) => ({ stage: p.photoInfo?.[u]?.stage ?? "progress", status: "approved" as const }))),
  }));
  const lacking = rows.filter((r) => r.state !== "complete");
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">Ringkasan</h2>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
        {(Object.keys(VISIBILITY_LABEL) as Visibility[]).map((v) => (
          <div key={v} className="rounded-lg border border-line bg-surface p-3">
            <dt className="text-xs text-muted">{VISIBILITY_LABEL[v]}</dt>
            <dd className="text-2xl font-bold text-accent">{rows.filter((r) => r.visibility === v).length}</dd>
          </div>
        ))}
        {(Object.keys(COMPLETENESS_LABEL) as Completeness[]).map((c) => (
          <div key={c} className="rounded-lg border border-line bg-surface p-3">
            <dt className="text-xs text-muted">{COMPLETENESS_LABEL[c]}</dt>
            <dd className="text-2xl font-bold text-accent">{rows.filter((r) => r.state === c).length}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-3 rounded-lg border border-line bg-surface p-3">
        <summary className="cursor-pointer text-sm font-semibold">Proyek yang kurang foto ({lacking.length})</summary>
        <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto text-sm">
          {lacking.map(({ p, state }) => (
            <li key={p.id} className="flex justify-between gap-2">
              <Link href={`/admin/proyek/${p.id}`} className="text-accent hover:underline">{p.name} ({p.year})</Link>
              <span className="shrink-0 text-xs text-muted">{COMPLETENESS_LABEL[state]}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function CreateLink({ projects, busy, onCreate }: { projects: Project[]; busy: boolean; onCreate: (body: object) => Promise<boolean> }) {
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(14);
  const [pin, setPin] = useState("");
  const [autoPublish, setAutoPublish] = useState(false);
  const [scope, setScope] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const tokens = searchTokens(query);
  return (
    <form
      className="mt-2 space-y-3 rounded-lg border border-line bg-surface p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onCreate({ action: "create", label, days, pin, autoPublish, projectIds: scope })) {
          setLabel("");
          setPin("");
          setAutoPublish(false);
          setScope([]);
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Label<input required value={label} onChange={(e) => setLabel(e.target.value)} className={field} placeholder="Contoh: Pak Direktur" /></label>
        <label className="text-sm">Berlaku (hari)<input type="number" min={1} max={365} required value={days} onChange={(e) => setDays(Number(e.target.value))} className={field} /></label>
        <label className="text-sm">PIN (opsional)<input inputMode="numeric" pattern="\d{4,12}" value={pin} onChange={(e) => setPin(e.target.value)} className={field} placeholder="4-12 angka" /></label>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" role="switch" className="mt-0.5 h-5 w-5 accent-[#0b6aa8]" checked={autoPublish} onChange={(e) => setAutoPublish(e.target.checked)} />
        <span>
          <span className="font-semibold">Terbitkan unggahan otomatis</span>
          <span className="block text-xs text-muted">Aktifkan hanya untuk tautan pemilik: foto yang diunggah langsung tayang tanpa moderasi.</span>
        </span>
      </label>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">Cakupan: {scope.length ? `${scope.length} proyek dipilih` : "semua proyek"}</summary>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari proyek..." aria-label="Cari proyek untuk cakupan" className={field} />
        <ul className="mt-2 max-h-60 overflow-y-auto">
          {projects.filter((p) => matchesAll([p.name, p.city, p.province, String(p.year)], tokens)).map((p) => (
            <li key={p.id}>
              <label className="flex items-center gap-2 py-1 text-sm">
                <input type="checkbox" checked={scope.includes(p.id)} onChange={(e) => setScope(e.target.checked ? [...scope, p.id] : scope.filter((x) => x !== p.id))} />
                {p.name} ({p.year})
              </label>
            </li>
          ))}
        </ul>
      </details>
      <button disabled={busy} className="btn btn-primary disabled:opacity-60">Buat tautan</button>
    </form>
  );
}

function ReviewAdmin() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [data, setData] = useState<Overview | null>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadProjects = useCallback(() => fetchProjects().then(setProjects).catch(() => setError("Daftar proyek gagal dimuat.")), []);
  const run = useCallback(async (body: object) => {
    setBusy(true);
    setError("");
    let ok = false;
    try {
      const next = await api(body);
      setData(next);
      if (next.path) {
        setLink(window.location.origin + next.path);
        setCopied(false);
      }
      ok = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal.");
    }
    setBusy(false);
    return ok;
  }, []);
  useEffect(() => {
    run({ action: "list" });
    loadProjects();
  }, [run, loadProjects]);

  const moderate = async (action: string, id: string) => {
    if (action === "delete" && !window.confirm("Hapus foto ini permanen?")) return;
    if (await run({ action, id })) loadProjects();
  };
  const photos = data?.photos ?? [];
  const groups = [
    { title: "Antrean moderasi", items: photos.filter((p) => p.status === "pending"), actions: [["approve", "Setujui"], ["reject", "Tolak"], ["delete", "Hapus"]] },
    { title: "Unggahan pemilik yang tayang", items: photos.filter((p) => p.status === "approved"), actions: [["reject", "Cabut"]] },
    { title: "Ditolak atau dicabut", items: photos.filter((p) => p.status === "rejected"), actions: [["approve", "Setujui"], ["delete", "Hapus"]] },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Review <span className="text-accent">Foto</span></h1>
        <Link href={adminListHref()} className="text-sm text-muted hover:text-ink">&larr; Kembali ke daftar</Link>
      </div>
      {error && <p role="alert" className="mt-4 rounded bg-danger/15 p-3 text-sm text-danger">{error}</p>}

      <h2 className="mt-6 text-lg font-bold">Tautan review</h2>
      {link && (
        <div role="status" className="mt-2 rounded-lg border border-ok/50 bg-ok/10 p-3 text-sm">
          <p className="font-semibold">Salin sekarang. Tautan ini tidak akan ditampilkan lagi.</p>
          <div className="mt-2 flex gap-2">
            <input readOnly value={link} aria-label="Tautan review" onFocus={(e) => e.target.select()} className="w-full rounded border border-line bg-surface px-2 py-2 text-xs" />
            <button type="button" className="btn btn-outline" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? "Tersalin" : "Salin"}</button>
          </div>
        </div>
      )}
      <CreateLink projects={projects} busy={busy} onCreate={run} />
      <ul className="mt-3 space-y-2">
        {data?.tokens.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.label}</p>
                <p className="text-xs text-muted">
                  {t.state} · sampai {new Date(t.expires_at).toLocaleDateString("id-ID")} · {t.project_ids ? `${t.project_ids.length} proyek` : "semua proyek"}
                  {t.has_pin ? " · PIN" : ""}{t.auto_publish ? " · terbit otomatis" : ""}
                </p>
              </div>
              {t.state === "Aktif" && <button type="button" disabled={busy} onClick={() => run({ action: "revoke", id: t.id })} className="btn border-danger/50 !py-1.5 text-danger">Cabut</button>}
            </li>
        ))}
      </ul>

      {groups.map((g) => (
        <section key={g.title} className="mt-8">
          <h2 className="text-lg font-bold">{g.title} ({g.items.length})</h2>
          <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {g.items.map((p) => (
              <li key={p.id} className="overflow-hidden rounded-lg border border-line bg-surface">
                <a href={p.url} target="_blank" rel="noreferrer" className="block aspect-[4/3] bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.thumb} alt={p.project} loading="lazy" className="h-full w-full object-cover" />
                </a>
                <div className="space-y-2 p-2 text-xs">
                  <p className="font-semibold">{p.project}</p>
                  <p className="text-muted">{stageLabel(p.stage)}{p.note ? ` · ${p.note}` : ""}</p>
                  <div className="flex flex-wrap gap-2">
                    {g.actions.map(([action, text]) => (
                      <button key={action} type="button" disabled={busy} onClick={() => moderate(action, p.id)} className="btn btn-outline !min-h-9 !px-3 !py-1 text-xs">{text}</button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <Summary projects={projects} />
    </div>
  );
}

export default function AdminReviewPage() {
  return <AdminGate>{() => <ReviewAdmin />}</AdminGate>;
}
