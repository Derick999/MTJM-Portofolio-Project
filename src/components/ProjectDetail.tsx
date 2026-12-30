"use client";

import { useEffect, useId, useRef, useState } from "react";
import { galleryPhotos, placeLabel, publicText, thumbUrl } from "@/lib/display";
import { resolveModel } from "@/config/services";
import { getDisplayTitle } from "@/lib/display-title";
import { projectLabelColor, serviceLabels } from "@/lib/service-display";
import { SITE } from "@/config/site";
import { mainSiteHref } from "@/lib/links";
import { useI18n } from "@/i18n/client";
import type { Project } from "@/lib/types";
import { CategoryIcon } from "./CategoryIcon";
import { ProjectPhoto } from "./ProjectPhoto";
import { ModelViewer } from "./ModelViewer";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** `allProjects` = seluruh proyek published (untuk membedakan nama kembar). */
export function ProjectDetail({ project, allProjects, onClose }: { project: Project; allProjects?: Project[]; onClose: () => void }) {
  const { lang, hasProvider, t } = useI18n();
  const title = getDisplayTitle(project, allProjects ?? [project], lang);
  const [idx, setIdx] = useState(0);
  const [zoom, setZoom] = useState(false);
  const zoomRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const cat = projectLabelColor(project, hasProvider ? lang : undefined);
  const layanan = serviceLabels(project, hasProvider ? lang : undefined);
  const photos = galleryPhotos(project);
  const main = photos[idx] ?? photos[0];
  const mainAlt = t("detail.photoAlt", { number: idx + 1, name: title });
  const wrap = (i: number) => (i + photos.length) % photos.length;
  const descriptionEn = lang === "en" ? publicText(project.description_en ?? "") : "";
  const description = descriptionEn || publicText(project.description);
  /** Mode Inggris tanpa deskripsi Inggris: tampil deskripsi Indonesia dengan keterangan. */
  const onlyIndonesian = lang === "en" && !descriptionEn;
  const scope = publicText(project.scope);

  // Focus trap: Tab berputar di dalam dialog; saat ditutup, fokus kembali ke elemen yang membukanya.
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // lightbox terbuka: Escape menutup lightbox dulu, dan Tab berputar di dalamnya
      if (e.key === "Escape") return zoomRef.current ? setZoom(false) : onCloseRef.current();
      if (e.key !== "Tab") return;
      const dialog = zoomRef.current ?? dialogRef.current;
      const nodes = dialog?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!dialog || !nodes?.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      if (trigger && trigger !== document.body && trigger.isConnected) trigger.focus();
    };
  }, []);

  const rows: [string, string][] = [
    [t("detail.owner"), SITE.showClientNames ? project.owner : ""],
    [t("detail.customer"), SITE.showClientNames ? project.customer : ""],
    [t("detail.year"), String(project.year)],
    [t("detail.location"), placeLabel(project)],
    [t("detail.service"), layanan.length ? layanan.join(", ") : cat.label],
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy/60 sm:items-stretch sm:justify-end" onClick={onClose}>
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-line bg-bg sm:max-h-none sm:max-w-xl sm:rounded-none sm:border-l sm:border-t-0"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line p-4">
          <div className="flex min-w-0 items-start gap-3">
            {photos.length === 0 && (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg" style={{ color: cat.color, background: `${cat.color}1a` }}>
                <CategoryIcon category={project.category} className="h-8 w-8" />
              </span>
            )}
            <div className="min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: cat.color }}>
                {cat.label}
              </span>
              <h2 id={titleId} className="font-display text-2xl font-bold leading-tight">
                {title}
              </h2>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label={t("detail.close")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-2xl leading-none hover:border-accent"
          >
            &times;
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {photos.length > 0 && (
            <div>
              {/* Bingkai berukuran tetap: foto tampil utuh (tegak maupun mendatar) dan layout tidak loncat saat dimuat. */}
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-label={t("detail.photoZoom")}
                className="relative block aspect-square max-h-[80dvh] w-full cursor-zoom-in overflow-hidden rounded-lg bg-surface-2"
              >
                <ProjectPhoto key={main} src={main} alt={mainAlt} sizes="(max-width: 640px) 100vw, 576px" priority contain />
              </button>
              {photos.length > 1 && (
                <ul className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label={t("detail.photoPicker")}>
                  {photos.map((src, i) => (
                    <li key={src}>
                      <button
                        onClick={() => setIdx(i)}
                        aria-label={t("detail.photo", { number: i + 1 })}
                        aria-current={i === idx}
                        className={`relative block h-14 w-20 overflow-hidden rounded border-2 ${i === idx ? "border-accent" : "border-transparent opacity-70"}`}
                      >
                        <ProjectPhoto src={thumbUrl(project, src)} alt="" sizes="80px" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {photos.length === 0 && (
            <figure>
              <div className="relative h-64">
                <ModelViewer category={resolveModel(project.services[0] ?? "") ?? project.category} label={cat.label} />
                <span className="absolute left-2 top-2 rounded-full bg-navy/75 px-2.5 py-0.5 text-xs font-medium text-white">{t("detail.illustration")}</span>
              </div>
            </figure>
          )}

          <dl className="grid grid-cols-2 gap-3 text-sm">
            {rows
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="rounded border border-line bg-surface p-2">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
          </dl>

          {description && (
            <section>
              <h3 className="font-display text-lg font-bold text-accent">{t("detail.description")}</h3>
              {onlyIndonesian && <p className="mb-1 text-xs italic text-muted">{t("detail.descriptionIdOnly")}</p>}
              <p lang={onlyIndonesian ? "id" : undefined} className="whitespace-pre-line text-sm leading-relaxed text-ink/90">{description}</p>
            </section>
          )}
          {scope && (
            <section>
              <h3 className="font-display text-lg font-bold text-accent">{t("detail.scope")}</h3>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink/90">{scope}</p>
            </section>
          )}
          <a
            href={mainSiteHref("proyek", lang)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            {t("detail.moreInfo")} &rarr;
          </a>
        </div>

        {zoom && main && (
          <div ref={zoomRef} role="dialog" aria-modal="true" aria-label={mainAlt} onClick={() => setZoom(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/95">
            <div className="relative h-[80dvh] w-[94vw]">
              <ProjectPhoto key={main} src={main} alt={mainAlt} sizes="100vw" contain />
            </div>
            <button type="button" autoFocus onClick={() => setZoom(false)} aria-label={t("detail.photoZoomClose")} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-2xl leading-none text-white hover:bg-white/30">
              &times;
            </button>
            {photos.length > 1 &&
              [-1, 1].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIdx(wrap(idx + d));
                  }}
                  aria-label={t("detail.photo", { number: wrap(idx + d) + 1 })}
                  className={`absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-xl text-white hover:bg-black/70 ${d < 0 ? "left-2" : "right-2"}`}
                >
                  {d < 0 ? "←" : "→"}
                </button>
              ))}
          </div>
        )}
      </aside>
    </div>
  );
}
