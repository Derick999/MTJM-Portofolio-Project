import Image from "next/image";
import Link from "next/link";
import { GROUPS, servicesOf, type GroupInfo, type GroupSlug } from "@/config/services";
import type { CategoryId } from "@/config/categories";
import type { GroupCover, HomeSummary } from "@/lib/home-server";
import { CategoryIcon } from "@/components/CategoryIcon";
import { localizeHref, translator, type Lang } from "@/i18n";
import { getLang } from "@/i18n/server";

// Ikon garis yang mewakili tiap group (dipakai bila tidak ada foto sama sekali).
const GROUP_ICON: Record<GroupSlug, CategoryId> = {
  "power-plant": "power-plant",
  mechanical: "piping",
  electrical: "electrical-work",
  "civil-architecture": "civil-steel",
  "water-treatment": "water",
  "storage-tank-boilers": "storage-tanks",
  "relocation-dismantling": "relokasi",
  "industrial-factory": "industrial-maintenance",
};

const SIZES = "(max-width: 559px) 100vw, 40vw";

const CoverLabel = ({ name }: { name: string }) => (
  <span className="max-w-full rounded-2xl bg-navy/75 px-3 py-1 text-xs font-medium text-white">
    <span className="line-clamp-2">{name}</span>
  </span>
);

/** Sisi foto (sekitar 40%): (a) cover pilihan admin atau foto proyek asli + keterangan nama (tautan ke drawer), (b) foto sementara tanpa keterangan, (c) panel pola warna group. */
function PhotoSide({ group, cover, fallback, lang }: { group: GroupInfo; cover: GroupCover | undefined; fallback: string | undefined; lang: Lang }) {
  const frame = "relative aspect-video min-[560px]:aspect-auto min-[560px]:w-[40%] min-[560px]:shrink-0";
  if (cover) {
    return (
      <div className={frame}>
        <Image src={cover.url} alt={cover.name} fill sizes={SIZES} className="object-cover" style={{ objectPosition: cover.position }} />
        {cover.slug ? (
          <Link href={localizeHref(`/proyek?p=${cover.slug}`, lang)} className="absolute inset-0 flex items-end p-3" aria-label={translator(lang)("services.viewProject", { name: cover.name })}>
            <CoverLabel name={cover.name} />
          </Link>
        ) : (
          cover.name && (
            <span className="absolute inset-0 flex items-end p-3">
              <CoverLabel name={cover.name} />
            </span>
          )
        )}
      </div>
    );
  }
  if (fallback) {
    return (
      <div className={frame}>
        <Image src={fallback} alt="" fill sizes={SIZES} className="object-cover" />
      </div>
    );
  }
  return (
    <div className={`${frame} overflow-hidden`} style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${group.color} 35%, #ffffff) 0%, ${group.color} 100%)` }} aria-hidden>
      <svg className="absolute inset-0 h-full w-full text-white/25" aria-hidden>
        <defs>
          <pattern id={`dots-${group.slug}`} width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="7" cy="7" r="1.6" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#dots-${group.slug})`} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-white/90">
        <CategoryIcon category={GROUP_ICON[group.slug]} className="h-20 w-20" />
      </div>
    </div>
  );
}

/** Kartu group memanjang: sisi teks (sekitar 60%, panel warna group) dan sisi foto (sekitar 40%), bergantian kiri/kanan. Tanpa angka jumlah. */
function GroupCard({
  group,
  index,
  counts,
  cover,
  fallback,
  lang,
}: {
  group: GroupInfo;
  index: number;
  counts: HomeSummary["counts"];
  cover: GroupCover | undefined;
  fallback: string | undefined;
  lang: Lang;
}) {
  const t = translator(lang);
  // Jumlah hanya dipakai untuk menyaring (sub-layanan tanpa proyek tidak tampil); tidak ditampilkan.
  const services = servicesOf(group.slug).filter((s) => !counts || (counts[s.slug] ?? 0) > 0);
  const idTitle = `grp-${group.slug}`;
  // Foto ada lebih dulu di DOM (banner di atas pada HP portrait). Baris: genap = foto kanan, ganjil = foto kiri.
  const dir = index % 2 === 0 ? "min-[560px]:flex-row-reverse" : "min-[560px]:flex-row";
  return (
    <article aria-labelledby={idTitle} className={`flex flex-col overflow-hidden rounded-2xl border border-line shadow-sm min-[560px]:min-h-[220px] ${dir}`}>
      <PhotoSide group={group} cover={cover} fallback={fallback} lang={lang} />
      <div
        className="on-navy flex flex-1 flex-col justify-center gap-3 p-4 text-white sm:p-6"
        style={{ background: `linear-gradient(135deg, ${group.color} 0%, color-mix(in srgb, ${group.color} 62%, #14144a) 100%)` }}
      >
        <div>
          <h3 id={idTitle} className="text-xl font-bold leading-snug">
            {t(`group.${group.slug}.label`)}
          </h3>
          <p className="mt-1 max-w-xl text-sm text-white/85">{t(`group.${group.slug}.blurb`)}</p>
        </div>
        {services.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label={t("services.listLabel", { group: t(`group.${group.slug}.label`) })}>
            {services.map((s) => (
              <li key={s.slug}>
                <Link href={localizeHref(`/proyek?layanan=${s.slug}`, lang)} className="inline-flex min-h-11 items-center rounded-full border border-white/40 bg-white/10 px-4 text-sm font-medium hover:bg-white/25">
                  {t(`service.${s.slug}.label`)}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href={localizeHref(`/proyek?layanan=${group.slug}`, lang)} className="btn btn-white self-start">
          {t("services.view")} <span aria-hidden>&rarr;</span>
        </Link>
      </div>
    </article>
  );
}

/** Section "Layanan Kami": kartu group memanjang satu kolom. Tanpa peta, 3D, atau JavaScript klien. */
export async function ServiceCards({ summary, groupFallback }: { summary: HomeSummary; groupFallback: Partial<Record<string, string>> }) {
  const lang = await getLang();
  const t = translator(lang);
  const visible = GROUPS.filter((g) => !summary.counts || (summary.counts[g.slug] ?? 0) > 0);
  return (
    <section id="layanan" aria-labelledby="judul-layanan" className="mx-auto mt-16 max-w-7xl px-4">
      <h2 id="judul-layanan" className="text-2xl font-bold sm:text-3xl">
        {t("services.titleStart")} <span className="text-accent">{t("services.titleAccent")}</span>
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">{t("services.intro")}</p>
      <div className="mt-6 flex flex-col gap-4">
        {visible.map((g, i) => (
          <GroupCard key={g.slug} group={g} index={i} counts={summary.counts} cover={summary.covers[g.slug]} fallback={groupFallback[g.slug]} lang={lang} />
        ))}
      </div>
    </section>
  );
}
