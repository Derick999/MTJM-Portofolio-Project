import { CATEGORY_MAP } from "@/config/categories";
import { GROUP_MAP, SERVICE_MAP, isService } from "@/config/services";
import { translator, type Lang } from "@/i18n";
import type { Project } from "./types";

/**
 * Label dan warna tampilan proyek: layanan utama + warna group-nya. Proyek tanpa layanan memakai kategori lama.
 * Tanpa `lang` (video promosi): label baku dari config.
 */
export function projectLabelColor(p: Pick<Project, "services" | "category">, lang?: Lang): { label: string; color: string } {
  const main = p.services[0];
  if (isService(main)) return { label: lang ? translator(lang)(`service.${main}.label`) : SERVICE_MAP[main].label, color: GROUP_MAP[SERVICE_MAP[main].group].color };
  const c = CATEGORY_MAP[p.category];
  return { label: lang ? translator(lang)(`category.${p.category}`) : c.label, color: c.color };
}

/** Semua layanan proyek (utama dulu), mis. ["Sistem Perpipaan", "HVAC"]. */
export const serviceLabels = (p: Pick<Project, "services">, lang?: Lang): string[] =>
  p.services.filter(isService).map((s) => (lang ? translator(lang)(`service.${s}.label`) : SERVICE_MAP[s].label));
