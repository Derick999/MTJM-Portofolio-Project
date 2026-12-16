"use client";

import { usePathname } from "next/navigation";

/** Sembunyikan isi (server component sebagai children) di halaman admin dan halaman review pemilik. */
export function HideOnAdmin({ children }: { children: React.ReactNode }) {
  return /^\/(admin|review)/.test(usePathname()) ? null : <>{children}</>;
}
