import type { Metadata } from "next";
import { localizeHref, type Lang } from "./index";

/** canonical + hreflang untuk satu halaman. `path` = alamat versi Indonesia (boleh berparameter). */
export function pageAlternates(path: string, lang: Lang): Metadata["alternates"] {
  return {
    canonical: localizeHref(path, lang),
    languages: { id: path, en: localizeHref(path, "en"), "x-default": path },
  };
}

export const OG_LOCALE: Record<Lang, string> = { id: "id_ID", en: "en_US" };
