// Filter tahun daftar admin disimpan di URL (?year=2018,2019). Salinannya di sessionStorage dipakai halaman edit
// untuk kembali ke daftar dengan filter yang sama.

const KEY = "admin-filter-tahun";

const href = (years: string, extra = "") => {
  const params = [years && `year=${years}`, extra].filter(Boolean).join("&");
  return params ? `/admin?${params}` : "/admin";
};

export const readYears = (): number[] =>
  (new URLSearchParams(window.location.search).get("year") ?? "").split(",").map(Number).filter((y) => Number.isInteger(y) && y > 0);

export function writeYears(years: number[]) {
  const value = years.join(",");
  sessionStorage.setItem(KEY, value);
  window.history.replaceState(null, "", href(value));
}

/** Alamat daftar admin dengan filter terakhir; `extra` = parameter tambahan, mis. "saved=1". */
export const adminListHref = (extra?: string): string =>
  href(typeof window === "undefined" ? "" : (sessionStorage.getItem(KEY) ?? ""), extra);
