"use client";

import type { Project } from "@/lib/types";
import { cardPhoto, placeLabel, publicClient } from "@/lib/display";
import { getDisplayTitle } from "@/lib/display-title";
import { useI18n } from "@/i18n/client";
import { projectLabelColor } from "@/lib/service-display";
import { CategoryIcon } from "./CategoryIcon";
import { ProjectPhoto } from "./ProjectPhoto";

interface Props {
  projects: Project[] | null;
  onSelect: (p: Project) => void;
  /** Seluruh proyek published (untuk membedakan nama kembar). Bawaan: `projects`. */
  allProjects?: Project[];
  error?: string | null;
  /** Tampilkan label kategori (dipakai di tab "Semua"). */
  showCategory?: boolean;
  /** Tata letak grid beberapa kolom (halaman pencarian), bukan satu kolom. */
  grid?: boolean;
  /** Isi pesan saat tidak ada hasil (menyesuaikan filter yang aktif). */
  emptyMessage?: React.ReactNode;
}

export function ProjectList({ projects, allProjects, onSelect, error, showCategory = false, grid = false, emptyMessage }: Props) {
  const { lang, hasProvider, t } = useI18n();
  if (error) return <p className="rounded border border-danger/50 bg-danger/10 p-4 text-sm">{error}</p>;

  if (!projects) {
    return (
      <ul className="space-y-3" aria-busy="true" aria-label={t("list.loading")}>
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="skeleton h-24 rounded-lg" />
        ))}
      </ul>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">
        {emptyMessage ?? t("list.empty")}
      </div>
    );
  }

  return (
    <ul className={grid ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3" : "space-y-3"}>
      {projects.map((p) => {
        const photo = cardPhoto(p);
        const sd = projectLabelColor(p, hasProvider ? lang : undefined);
        return (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => onSelect(p)}
            className="group flex w-full gap-3 rounded-lg border border-line bg-surface p-2 text-left transition hover:border-accent"
          >
            {photo ? (
              <span className="relative h-20 w-28 shrink-0 overflow-hidden rounded bg-surface-2">
                <ProjectPhoto src={photo} alt="" sizes="112px" />
              </span>
            ) : (
              <span
                className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded"
                style={{ color: sd.color, background: `${sd.color}1a` }}
              >
                <CategoryIcon category={p.category} className="h-10 w-10" />
                <span className="text-[10px] font-semibold uppercase tracking-wide">{t("detail.illustration")}</span>
              </span>
            )}
            <span className="min-w-0 flex-1 py-0.5">
              <span className="block line-clamp-3 text-base font-bold leading-tight group-hover:text-accent">
                {getDisplayTitle(p, allProjects ?? projects, lang)}
              </span>
              {showCategory && (
                <span className="block text-xs font-semibold uppercase tracking-wide" style={{ color: sd.color }}>
                  {sd.label}
                </span>
              )}
              {(publicClient(p) || !showCategory) && (
                <span className="block truncate text-sm text-muted">{publicClient(p) || sd.label}</span>
              )}
              <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                <span>{p.year}</span>
                <span className="truncate">
                  {placeLabel(p)}
                </span>
              </span>
            </span>
          </button>
        </li>
        );
      })}
    </ul>
  );
}
