import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, isLang, LANG_COOKIE, LANG_HEADER, LANG_PARAM, type Lang } from "@/i18n";

const COOKIE = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };

/**
 * Menentukan bahasa tiap halaman: ?lang=en = Inggris, tanpa parameter = Indonesia. Pilihan disimpan di cookie:
 * - ?lang=id menyimpan "id" lalu mengalihkan ke alamat bersih (tanpa lang);
 * - pengunjung yang pernah memilih Inggris dan membuka alamat tanpa lang dialihkan ke ?lang=en (parameter lain tetap).
 * Halaman admin selalu bahasa Indonesia.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  // admin, halaman review pemilik, dan API: selalu bahasa Indonesia, tanpa pengalihan bahasa
  const admin = /^\/(admin|review|api)(\/|$)/.test(url.pathname);
  const asked = url.searchParams.get(LANG_PARAM);
  let lang: Lang = DEFAULT_LANG;

  if (!admin) {
    if (asked === DEFAULT_LANG) {
      const clean = url.clone();
      clean.searchParams.delete(LANG_PARAM);
      const res = NextResponse.redirect(clean);
      res.cookies.set(LANG_COOKIE, DEFAULT_LANG, COOKIE);
      return res;
    }
    if (asked === null && request.method === "GET" && request.cookies.get(LANG_COOKIE)?.value === "en") {
      const target = url.clone();
      target.searchParams.set(LANG_PARAM, "en");
      return NextResponse.redirect(target);
    }
    if (isLang(asked)) lang = asked;
  }

  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  const res = NextResponse.next({ request: { headers } });
  if (!admin && lang === "en") res.cookies.set(LANG_COOKIE, lang, COOKIE);
  return res;
}

// halaman saja: aset Next dan file statis (punya titik: .png, .xml, .json) tidak lewat sini
export const config = { matcher: ["/((?!_next/|.*\\..*).*)"] };
