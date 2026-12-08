import { asc } from "drizzle-orm";
import { db } from "@/db";
import { curriculumNodes, sciences } from "@/db/schema";
import { buildHierarchyTree, flattenTreeForSelect } from "@/lib/tree";
import { BookEditor } from "@/components/admin/book-editor";

export const dynamic = "force-dynamic";

export default async function AdminNewBookPage() {
  const [allNodes, allSciences] = await Promise.all([
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db
      .select({ id: sciences.id, name: sciences.name })
      .from(sciences)
      .orderBy(asc(sciences.sortOrder)),
  ]);

  const treeOptions = flattenTreeForSelect(buildHierarchyTree(allNodes, []));
  return <BookEditor treeOptions={treeOptions} sciences={allSciences} />;
}
