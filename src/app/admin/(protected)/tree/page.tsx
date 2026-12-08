import { asc } from "drizzle-orm";
import { db } from "@/db";
import { books, curriculumNodes, nodeBooks } from "@/db/schema";
import { TreeBuilder } from "@/components/admin/tree-builder";

export const dynamic = "force-dynamic";

export default async function AdminTreePage() {
  const [allNodes, allLinks, allBooks] = await Promise.all([
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.query.nodeBooks.findMany({
      orderBy: [asc(nodeBooks.sortOrder), asc(nodeBooks.id)],
      with: {
        book: { columns: { id: true, slug: true, title: true, author: true } },
      },
    }),
    db
      .select({ id: books.id, title: books.title, author: books.author })
      .from(books)
      .orderBy(asc(books.title)),
  ]);

  return (
    <TreeBuilder
      initialNodes={allNodes}
      initialLinks={allLinks}
      allBooks={allBooks}
    />
  );
}
