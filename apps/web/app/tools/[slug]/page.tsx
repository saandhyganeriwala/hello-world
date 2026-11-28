import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TOOLS, toolBySlug, CATEGORY_LABEL } from "@fdl/ui/registry";
import { CONTENT } from "@/lib/content";
import { SITE } from "@/lib/site";
import ToolClient from "@/components/ToolClient";

export const dynamicParams = false;
export function generateStaticParams() {
  return TOOLS.filter((t) => CONTENT[t.id]).map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const t = toolBySlug(slug);
  const c = t && CONTENT[t.id];
  if (!t || !c) return {};
  return {
    title: c.seoTitle, description: c.description,
    alternates: { canonical: `/tools/${t.slug}` },
    openGraph: { title: c.seoTitle, description: c.description, url: `${SITE.url}/tools/${t.slug}`, type: "website" },
  };
}

export default async function ToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = toolBySlug(slug);
  const c = t && CONTENT[t.id];
  if (!t || !c) notFound();
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "WebApplication", name: t.short, description: c.description, applicationCategory: "FinanceApplication", operatingSystem: "Any (runs in the browser)", isAccessibleForFree: true, url: `${SITE.url}/tools/${t.slug}`, offers: { "@type": "Offer", price: "0", priceCurrency: "INR" } },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: c.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Tools", item: `${SITE.url}/tools` }, { "@type": "ListItem", position: 2, name: t.short, item: `${SITE.url}/tools/${t.slug}` }] },
  ];
  const related = t.related.map((id) => TOOLS.find((x) => x.id === id)!).filter((x) => CONTENT[x.id]);
  return (
    <div className="wrap toolpage">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/tools">Tools</Link> / {t.categories.map((k) => CATEGORY_LABEL[k]).join(" · ")} / Tool {t.n}</nav>
      <h1 className="sr-only">{t.short}</h1>
      <ToolClient toolId={t.id} />
      <div className="toolinfo">
        <nav className="toc" aria-label="About this tool">
          <ul>
            <li><a href="#about">About this tool</a></li>
            <li><a href="#example">Worked example</a></li>
            <li><a href="#assumptions">Assumptions</a></li>
            <li><a href="#method">Methodology</a></li>
            <li><a href="#limitations">Limitations</a></li>
            <li><a href="#sources">Sources</a></li>
            <li><a href="#faq">FAQ</a></li>
          </ul>
        </nav>
        <article className="prose">
          <h2 id="about" style={{ marginTop: 0 }}>About this tool</h2>
          {c.intro.map((p, k) => <p key={k}>{p}</p>)}
          <h2 id="example">{c.example.title}</h2>
          {c.example.body.map((p, k) => <p key={k}>{p}</p>)}
          <h2 id="assumptions">Assumptions</h2>
          <ul>{c.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          <h2 id="method">Methodology</h2>
          <ul>{c.method.map((a) => <li key={a}>{a}</li>)}</ul>
          <h2 id="limitations">Limitations</h2>
          <ul>{c.limitations.map((a) => <li key={a}>{a}</li>)}</ul>
          <h2 id="sources">Sources</h2>
          <ul>{c.sources.map((s) => <li key={s.label}>{s.url ? <a href={s.url} rel={s.url.startsWith("http") ? "noopener noreferrer" : undefined}>{s.label}</a> : s.label}</li>)}</ul>
          <h2 id="faq">Frequently asked questions</h2>
          <div className="faq">{c.faqs.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>
          {related.length ? (<><h2>Related tools</h2><ul>{related.map((r) => <li key={r.id}><Link href={`/tools/${r.slug}`}>{r.short}</Link> — {r.outcome}</li>)}</ul></>) : null}
        </article>
      </div>
    </div>
  );
}
