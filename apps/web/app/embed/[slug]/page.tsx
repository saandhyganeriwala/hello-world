import { notFound } from "next/navigation";
import { TOOLS, toolBySlug } from "@fdl/ui/registry";
import EmbedClient from "@/components/EmbedClient";
export const dynamicParams = false;
export const metadata = { robots: { index: false, follow: false } };
export function generateStaticParams() { return TOOLS.map((t) => ({ slug: t.slug })); }
export default async function Embed({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const t = toolBySlug(slug); if (!t) notFound();
  return <EmbedClient toolId={t.id} />;
}
