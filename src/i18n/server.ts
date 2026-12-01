import { headers } from "next/headers";
import { DEFAULT_LANG, isLang, LANG_HEADER, localizeHref, translator, type Lang } from "./index";

/** Bahasa permintaan ini (diisi src/proxy.ts). */
export async function getLang(): Promise<Lang> {
  const v = (await headers()).get(LANG_HEADER);
  return isLang(v) ? v : DEFAULT_LANG;
}

export async function getI18n() {
  const lang = await getLang();
  return { lang, t: translator(lang), href: (to: string) => localizeHref(to, lang) };
}
