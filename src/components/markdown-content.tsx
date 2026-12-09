import React from "react";

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-bold text-[var(--text-main)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

/**
 * Lightweight, zero-dependency RTL/LTR Markdown renderer
 * tailored for scholarly explanations (headings, bullet/numbered lists, bold, quotes, paragraphs).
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
              className="flex items-start gap-2.5 text-sm sm:text-[15px] leading-relaxed text-[var(--text-main)]"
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
              className="flex items-start gap-2.5 text-sm sm:text-[15px] leading-relaxed text-[var(--text-main)]"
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
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p
        key={`p-${i}`}
        className="text-sm sm:text-[15px] leading-8 text-[var(--text-main)]"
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
