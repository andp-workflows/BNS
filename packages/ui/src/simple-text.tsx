import { Fragment, type ReactNode } from "react";

/**
 * TASK-23: the website's simple formatting, shared by the shop and the OPS preview.
 * Paragraphs (a blank line), line breaks, **bold**, *italic* and [links](https://…). Nothing else:
 * no HTML is ever rendered, so text typed in OPS cannot inject markup.
 */
export type Inline = { t: "text" | "b" | "i"; v: string } | { t: "a"; v: string; href: string };

const SAFE_URL = /^(https:\/\/|mailto:)[^\s"<>]+$/i;
const TOKEN = /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*/g;

/** One paragraph line → inline pieces. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index > at) out.push({ t: "text", v: line.slice(at, m.index) });
    if (m[1] !== undefined) {
      if (SAFE_URL.test(m[2])) out.push({ t: "a", v: m[1], href: m[2] });
      else out.push({ t: "text", v: m[0] });
    } else if (m[3] !== undefined) out.push({ t: "b", v: m[3] });
    else out.push({ t: "i", v: m[4] });
    at = m.index + m[0].length;
  }
  if (at < line.length) out.push({ t: "text", v: line.slice(at) });
  return out;
}

/** Text → paragraphs → lines. */
export function parseSimpleText(text: string): string[][] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trimEnd()).filter((l, i, a) => l || (i > 0 && i < a.length - 1)))
    .filter((p) => p.some((l) => l.trim()));
}

/** The same text without its marks (for counts and previews). */
export function plainText(text: string): string {
  return parseSimpleText(text)
    .map((p) => p.map((l) => parseInline(l).map((x) => x.v).join("")).join(" "))
    .join("\n\n");
}

export function SimpleText({
  text,
  className,
  paragraphClassName,
  paragraphStyle,
  linkStyle,
}: {
  text: string;
  className?: string;
  paragraphClassName?: string;
  paragraphStyle?: React.CSSProperties;
  linkStyle?: React.CSSProperties;
}) {
  const paras = parseSimpleText(text);
  const piece = (x: Inline, k: number): ReactNode => {
    if (x.t === "b") return <strong key={k}>{x.v}</strong>;
    if (x.t === "i") return <em key={k}>{x.v}</em>;
    if (x.t === "a")
      return (
        <a key={k} href={x.href} style={linkStyle} {...(x.href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {x.v}
          {x.href.startsWith("https://") && <span className="sr-only bx-sr"> (opens in a new tab)</span>}
        </a>
      );
    return <Fragment key={k}>{x.v}</Fragment>;
  };
  return (
    <div className={className}>
      {paras.map((lines, i) => (
        <p key={i} className={paragraphClassName} style={paragraphStyle}>
          {lines.map((l, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {parseInline(l).map(piece)}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
