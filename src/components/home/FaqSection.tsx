"use client";

import { useId, useState } from "react";
import { FAQ } from "@/config/faq";
import { useI18n } from "@/i18n/client";
import { mainSiteHref } from "@/lib/links";

/** FAQ: accordion aksesibel (tombol dengan aria-expanded, satu terbuka pada satu waktu) + data terstruktur FAQPage. */
export function FaqSection() {
  const base = useId();
  const [open, setOpen] = useState<number | null>(null);
  const { lang, t } = useI18n();
  const items = FAQ.map((f) => ({ ...f, q: t(`faq.${f.id}.q`), a: t(`faq.${f.id}.a`) }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: `${f.a} ${t("faq.more")}: ${mainSiteHref("faq", lang)}` },
    })),
  };

  return (
    <section id="faq" aria-labelledby="judul-faq" className="mx-auto mt-16 max-w-3xl px-4">
      <h2 id="judul-faq" className="text-2xl font-bold sm:text-3xl">
        {t("faq.title")}
      </h2>
      <ul className="mt-5 divide-y divide-line rounded-2xl border border-line bg-surface shadow-sm">
        {items.map((f, i) => {
          const isOpen = open === i;
          return (
            <li key={f.id}>
              <h3>
                <button
                  type="button"
                  id={`${base}-q${i}`}
                  aria-expanded={isOpen}
                  aria-controls={`${base}-a${i}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left text-base font-semibold hover:text-accent sm:px-5"
                >
                  <span>{f.q}</span>
                  <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-lg leading-none transition ${isOpen ? "rotate-45 border-accent text-accent" : ""}`}>
                    +
                  </span>
                </button>
              </h3>
              <div id={`${base}-a${i}`} role="region" aria-labelledby={`${base}-q${i}`} hidden={!isOpen} className="px-4 pb-4 text-sm leading-relaxed text-muted sm:px-5 sm:text-base">
                <p>{f.a}</p>
                {f.contact && (
                  <a href={mainSiteHref("faq", lang, "contact")} target="_blank" rel="noopener noreferrer" className="mr-4 mt-2 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-2 hover:text-navy">
                    {t("faq.contact")} <span aria-hidden className="ml-1">&#8599;</span>
                  </a>
                )}
                <a href={mainSiteHref("faq", lang)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-2 hover:text-navy">
                  {t("faq.more")} <span aria-hidden className="ml-1">&#8599;</span>
                </a>
              </div>
            </li>
          );
        })}
      </ul>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </section>
  );
}
