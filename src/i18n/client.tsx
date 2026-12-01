"use client";

import { createContext, useContext, useMemo } from "react";
import { DEFAULT_LANG, localizeHref, translator, type Lang } from "./index";

// null = tanpa provider: komponen web yang dipakai video promosi (video/src). Teksnya tetap Indonesia, tanpa tombol bahasa,
// dan nama layanan memakai label asli config supaya tampilan video lama tidak berubah.
const LangContext = createContext<Lang | null>(null);

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useI18n() {
  const provided = useContext(LangContext);
  return useMemo(() => {
    const lang = provided ?? DEFAULT_LANG;
    return { lang, hasProvider: provided !== null, t: translator(lang), href: (to: string) => localizeHref(to, lang) };
  }, [provided]);
}
