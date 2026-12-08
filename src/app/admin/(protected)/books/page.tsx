import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { books, curriculumNodes } from "@/db/schema";
import { getNodeAncestors } from "@/lib/tree";
import { BooksManager } from "@/components/admin/books-manager";

export const dynamic = "force-dynamic";

export default async function AdminBooksPage() {
  const [list, allNodes] = await Promise.all([
    db.query.books.findMany({
      orderBy: [desc(books.createdAt)],
      with: {
        science: true,
        volumes: true,
        supplements: true,
        nodeBooks: true,
      },
    }),
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
  ]);

  const rows = list.map((b) => ({
    ...b,
    nodeLabels: b.nodeBooks.map((nb) =>
      getNodeAncestors(allNodes, nb.nodeId)
        .map((a) => a.name)
        .join(" › ")
    ),
  }));

  return <BooksManager initialBooks={rows} />;
}
