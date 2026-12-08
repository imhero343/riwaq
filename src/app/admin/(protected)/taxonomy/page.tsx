import { asc } from "drizzle-orm";
import { db } from "@/db";
import { sciences } from "@/db/schema";
import { TaxonomyManager } from "@/components/admin/taxonomy-manager";

export const dynamic = "force-dynamic";

export default async function AdminTaxonomyPage() {
  const allSciences = await db
    .select()
    .from(sciences)
    .orderBy(asc(sciences.sortOrder));

  return <TaxonomyManager initialSciences={allSciences} />;
}
