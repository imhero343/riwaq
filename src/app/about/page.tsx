import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { BookOpenCheck, ClipboardList, FileText, Headphones, Landmark, PlusCircle, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { curriculumNodes, nodeBooks } from "@/db/schema";
import { getServerLocale } from "@/lib/i18n-server";
import { localizeNode } from "@/lib/i18n";
import { ABOUT_MESSAGES } from "@/lib/about-i18n";
import { getContactInfo } from "@/lib/site-settings";
import { hasContact } from "@/lib/contact";
import { ContactButtons } from "@/components/contact-buttons";
import { RiwaqLogo } from "@/components/riwaq-logo";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const m = ABOUT_MESSAGES[await getServerLocale()];
  return { title: m.title, description: m.metaDescription };
}

const GOAL_ICONS = [BookOpenCheck, ClipboardList, Headphones, FileText];

export default async function AboutPage() {
  const locale = await getServerLocale();
  const m = ABOUT_MESSAGES[locale];
  const [rawNodes, links, contact] = await Promise.all([
    db.select().from(curriculumNodes).orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId }).from(nodeBooks),
    getContactInfo(),
  ]);
  const nodes = rawNodes.map((n) => localizeNode(n, locale));

  // Each top-level node (a seminary) with its levels and the distinct books anywhere below it.
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]));
  const rootOf = (id: number) => {
    let cur = id;
    for (let i = 0; i < 50; i++) {
      const p = parentOf.get(cur);
      if (p == null) return cur;
      cur = p;
    }
    return cur;
  };
  const booksByRoot = new Map<number, Set<number>>();
  for (const l of links) {
    const r = rootOf(l.nodeId);
    if (!booksByRoot.has(r)) booksByRoot.set(r, new Set());
    booksByRoot.get(r)!.add(l.bookId);
  }
  const hawzas = nodes
    .filter((n) => n.parentId == null)
    .map((n) => ({
      ...n,
      levels: nodes.filter((c) => c.parentId === n.id).map((c) => c.name),
      books: booksByRoot.get(n.id)?.size ?? 0,
    }))
    // A seminary only counts as "covered" once it has books.
    .filter((h) => h.books > 0);

  const labels = { whatsapp: m.whatsapp, call: m.call, telegram: m.telegram, email: m.email };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
      <header className="text-center space-y-4">
        <div className="flex justify-center">
          <RiwaqLogo size="lg" showText={false} />
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold">{m.title}</h1>
        <p className="text-lg font-semibold text-[var(--gold-dark)]">{m.lead}</p>
        <p className="text-[15px] leading-loose text-[var(--text-main)] max-w-2xl mx-auto">{m.intro}</p>
      </header>

      <section className="space-y-4" aria-labelledby="goals">
        <h2 id="goals" className="text-xl font-bold">{m.goalTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {m.goals.map((g, i) => {
            const Icon = GOAL_ICONS[i] ?? BookOpenCheck;
            return (
              <div key={g.title} className="riwaq-card p-5 flex gap-3">
                <span className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--gold-soft)] shrink-0">
                  <Icon className="w-5 h-5 text-[var(--gold-dark)]" aria-hidden />
                </span>
                <div>
                  <h3 className="font-bold">{g.title}</h3>
                  <p className="text-sm text-[var(--text-muted)] leading-relaxed mt-1">{g.body}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="riwaq-card p-5 flex gap-3">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center bg-emerald-500/10 shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-600" aria-hidden />
          </span>
          <div>
            <h3 className="font-bold">{m.reviewTitle}</h3>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed mt-1">{m.reviewBody}</p>
          </div>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="hawzas">
        <div>
          <h2 id="hawzas" className="text-xl font-bold">{m.hawzasTitle}</h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">{m.hawzasBody}</p>
        </div>
        <ul className="space-y-3">
          {hawzas.map((h) => (
            <li key={h.id}>
              <Link
                href={`/tree/${encodeURIComponent(h.slug)}`}
                className="riwaq-card p-5 flex gap-4 items-start hover:border-[var(--gold)] transition"
              >
                <span className="w-12 h-12 rounded-2xl flex items-center justify-center bg-[var(--gold-soft)] shrink-0">
                  <Landmark className="w-6 h-6 text-[var(--gold-dark)]" aria-hidden />
                </span>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-bold text-lg">{h.name}</h3>
                    <span className="text-xs font-semibold text-[var(--gold-dark)]">{m.booksCount(h.books)}</span>
                  </div>
                  {h.levels.length > 0 && (
                    <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                      <span className="sr-only">{m.levelsLabel}: </span>
                      {h.levels.join(" · ")}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>

        <div className="rounded-3xl border-2 border-dashed border-[var(--gold)] p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-bold text-[var(--gold-dark)]">
            <PlusCircle className="w-5 h-5" aria-hidden />
            {m.addHawzaTitle}
          </h3>
          <p className="text-sm leading-relaxed">{m.addHawzaBody}</p>
          {hasContact(contact) ? (
            <ContactButtons contact={contact} labels={labels} whatsappText={m.addHawzaMessage} compact />
          ) : (
            <p className="text-xs text-[var(--text-muted)]">{m.contactSoon}</p>
          )}
        </div>
      </section>

      <section id="contact" className="riwaq-card p-6 space-y-4 scroll-mt-24" aria-labelledby="contact-title">
        <div>
          <h2 id="contact-title" className="text-xl font-bold">{m.contactTitle}</h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">{m.contactBody}</p>
        </div>
        {hasContact(contact) ? (
          <ContactButtons contact={contact} labels={labels} />
        ) : (
          <p className="text-sm text-[var(--text-muted)]">{m.contactSoon}</p>
        )}
      </section>

      <footer className="text-center space-y-1 pb-4">
        <p className="font-bold">{contact.teamName || m.team}</p>
        <p className="text-sm text-[var(--text-muted)]">{m.free}</p>
      </footer>
    </div>
  );
}
