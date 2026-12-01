import { en } from "./en";
import { id, type MessageKey } from "./id";

export type { MessageKey };
export type Lang = "id" | "en";
export const LANGS: Lang[] = ["id", "en"];
export const DEFAULT_LANG: Lang = "id";
/** Nama parameter URL dan cookie pilihan bahasa. */
export const LANG_PARAM = "lang";
export const LANG_COOKIE = "lang";
/** Header permintaan yang diisi src/proxy.ts, dibaca server (src/i18n/server.ts). */
export const LANG_HEADER = "x-lang";

export const isLang = (v: unknown): v is Lang => v === "id" || v === "en";

const DICT: Record<Lang, Record<MessageKey, string>> = { id, en };

export type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export const translator =
  (lang: Lang): T =>
  (key, vars) =>
    DICT[lang][key].replace(/\{(\w+)\}/g, (m, name: string) => String(vars?.[name] ?? m));

/** Tautan internal sesuai bahasa: Indonesia = alamat apa adanya, Inggris = ditambah ?lang=en (parameter lain dan #bagian tetap). */
export function localizeHref(href: string, lang: Lang): string {
  if (lang === DEFAULT_LANG) return href;
  const [beforeHash, ...hash] = href.split("#");
  const url = `${beforeHash}${beforeHash.includes("?") ? "&" : "?"}${LANG_PARAM}=${lang}`;
  return hash.length ? `${url}#${hash.join("#")}` : url;
}
