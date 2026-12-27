import React from "react";
import { AyahText } from "./recitation";

/** `**bold**` inside a single line of text, for places that do not need full Markdown. */
export function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-bold text-[var(--text-main)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    // Cited verses become tappable inside a lesson that offers recitation; elsewhere this is plain text.
    return part.includes("﴿") ? <AyahText key={i} text={part} render={(s) => s} /> : <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

/**
 * Lightweight, zero-dependency RTL/LTR Markdown renderer
 * tailored for scholarly explanations (headings, bullet/numbered lists, tables, bold, quotes, paragraphs).
 */
export function MarkdownContent({
  content,
  dir,
}: {
  content: string;
  dir?: "rtl" | "ltr";
}) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i++;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h3
          key={i}
          className="text-base sm:text-lg font-bold pt-2"
          style={{ color: "var(--gold-dark)" }}
        >
          {renderInlineBold(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push(
        <h2
          key={i}
          className="text-lg sm:text-xl font-bold pt-3 text-[var(--text-main)]"
        >
          {renderInlineBold(line.slice(3))}
        </h2>
      );
      i++;
      continue;
    }

    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={i}
          className="rounded-2xl px-4 py-3 border-s-4 text-sm font-classical leading-loose"
          style={{
            backgroundColor: "var(--gold-soft)",
            borderColor: "var(--gold)",
          }}
        >
          {renderInlineBold(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Pipe table: | a | b |  then  |---|---|  then rows
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(
          lines[i]
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => c.trim())
        );
        i++;
      }
      const isSep = (r: string[]) => r.every((c) => /^:?-{2,}:?$/.test(c) || c === "");
      const head = rows.length > 1 && isSep(rows[1]) ? rows[0] : null;
      const body = head ? rows.slice(2) : rows.filter((r) => !isSep(r));
      blocks.push(
        <div key={`t-${i}`} className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[0.9em] border-collapse">
            {head && (
              <thead>
                <tr>
                  {head.map((c, ci) => (
                    <th
                      key={ci}
                      className="border border-[var(--border-soft)] px-2.5 py-1.5 text-start font-bold"
                      style={{ backgroundColor: "var(--gold-soft)" }}
                    >
                      {renderInlineBold(c)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, ci) => (
                    <td key={ci} className="border border-[var(--border-soft)] px-2.5 py-1.5 align-top leading-relaxed">
                      {renderInlineBold(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-2 ps-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-[1em] leading-[1.85] text-[var(--text-main)]"
            >
              <span
                className="w-2 h-2 rounded-full mt-2.5 shrink-0"
                style={{ backgroundColor: "var(--gold-dot)" }}
              />
              <span>{renderInlineBold(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-2.5 ps-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-[1em] leading-[1.85] text-[var(--text-main)]"
            >
              <span
                className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 text-white"
                style={{ backgroundColor: "var(--gold)" }}
              >
                {idx + 1}
              </span>
              <span>{renderInlineBold(item)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (merge consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("> ") &&
      !lines[i].trim().startsWith("|") &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p
        key={`p-${i}`}
        className="text-[1em] leading-[1.95] text-[var(--text-main)]"
      >
        {renderInlineBold(paraLines.join(" "))}
      </p>
    );
  }

  return (
    <div dir={dir} className="space-y-3.5 text-start">
      {blocks}
    </div>
  );
}
