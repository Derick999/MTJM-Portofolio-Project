import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t("notFound.title") };
}

export default async function NotFound() {
  const { t, href } = await getI18n();
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center">
      <p className="text-6xl font-bold text-accent sm:text-7xl" aria-hidden>
        404
      </p>
      <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{t("notFound.title")}</h1>
      <p className="mt-3 text-base leading-relaxed text-muted">
        {t("notFound.text")}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={href("/")} className="btn btn-primary">
          {t("notFound.home")}
        </Link>
        <Link href={href("/proyek")} className="btn btn-outline">
          {t("notFound.projects")}
        </Link>
      </div>
    </section>
  );
}
