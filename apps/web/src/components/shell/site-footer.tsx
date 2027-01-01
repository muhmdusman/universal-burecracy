"use client";

import Link from "next/link";
import { useT } from "@/i18n/provider";
import { Wordmark } from "./logo";

const REPO = "https://github.com/muhmdusman/universal-burecracy";

export function SiteFooter() {
  const t = useT();
  return (
    <footer data-pagefind-ignore className="no-print border-border/70 mt-24 border-t">
      <div className="mx-auto grid max-w-[1320px] gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <Wordmark />
          <p className="text-muted-foreground max-w-sm text-[13.5px] leading-relaxed">{t("footer.method")}</p>
          <p className="text-muted-foreground text-[12.5px]">{t("common.notLegalAdvice")}</p>
        </div>
        <FooterCol
          title="Tools"
          links={[
            ["/", t("nav.plan")],
            ["/xray/", t("nav.xray")],
            ["/simulators/", t("nav.simulators")],
            ["/letters/", t("nav.letters")],
          ]}
        />
        <FooterCol
          title="Knowledge"
          links={[
            ["/workflows/", t("nav.workflows")],
            ["/opportunities/", t("nav.opportunities")],
            ["/contradictions/", t("nav.contradictions")],
            ["/costs/", t("nav.costs")],
          ]}
        />
        <FooterCol
          title="Open"
          links={[
            ["/open-data/", t("nav.openData")],
            ["/llms.txt", "llms.txt"],
            ["/catalog.json", "catalog.json"],
            [REPO, "GitHub"],
          ]}
        />
      </div>
      <div className="border-border/70 text-muted-foreground mx-auto flex max-w-[1320px] flex-wrap items-center gap-3 border-t px-4 py-5 text-[12px] sm:px-6">
        <span>{t("footer.license")}</span>
        <span className="pill-mono">$0 runtime · static · offline-capable</span>
        <Link href="/about/" className="hover:text-foreground ms-auto underline-offset-4 hover:underline">
          {t("nav.about")}
        </Link>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="text-foreground mb-3 text-[12px] font-semibold tracking-wider uppercase">{title}</h2>
      <ul className="space-y-2 text-[13.5px]">
        {links.map(([href, label]) => (
          <li key={href}>
            {href.startsWith("http") || href.includes(".") ? (
              <a href={href} className="text-muted-foreground hover:text-foreground transition-colors">
                {label}
              </a>
            ) : (
              <Link href={href} className="text-muted-foreground hover:text-foreground transition-colors">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
