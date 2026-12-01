import type { Metadata } from "next";
import { cache } from "react";
import { ProjectSearch, type SearchParams } from "@/components/proyek/ProjectSearch";
import { SITE } from "@/config/site";
import { publicText } from "@/lib/display";
import { getDisplayTitle } from "@/lib/display-title";
import { fetchProjectsServer } from "@/lib/projects-server";

const pageTitle = "Cari Proyek";
const pageDescription = `Telusuri proyek ${SITE.name} berdasarkan layanan, lokasi, dan tahun: peta Indonesia, ilustrasi 3D, dan daftar proyek.`;

// Satu pengambilan data per permintaan, dipakai bersama oleh metadata dan halaman.
const getProjects = cache(fetchProjectsServer);

// Metadata dan Open Graph terpisah dari beranda (gambar tetap og.png). Tautan ke satu proyek (?p=slug) memakai judul tampilannya.
export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const { p: slug } = await searchParams;
  const projects = slug ? await getProjects() : null;
  const project = projects?.find((x) => x.slug === slug);
  const title = project ? getDisplayTitle(project, projects!) : pageTitle;
  const description = project ? publicText(project.description) || pageDescription : pageDescription;
  return {
    title,
    description,
    alternates: { canonical: "/proyek" },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: SITE.name,
      url: project ? `/proyek?p=${project.slug}` : "/proyek",
      title: `${title} | ${SITE.short}`,
      description,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: SITE.name }],
    },
    twitter: { card: "summary_large_image", title: `${title} | ${SITE.short}`, description, images: ["/og.png"] },
  };
}

export default async function ProyekPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  // Semua proyek published diambil sekali di server; filter dilakukan di klien.
  const projects = await getProjects();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
      <ProjectSearch initialProjects={projects} initial={sp} />
    </div>
  );
}
