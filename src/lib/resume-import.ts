import { createHash } from "node:crypto";

function normalize(text: string) {
  // Only collapse equivalent wording. Keep metrics, scope, technologies,
  // negations and word order so separate achievements survive import.
  return text.normalize("NFC").toLowerCase()
    .replace(/\s+/g, " ").trim()
    .replace(/[.;]$/, "")
    .replace(/\bspring[- ]?boot\b/g, "spring boot")
    .replace(/\bnext\.?js\b/g, "next.js")
    .replace(/^i /, "")
    .replace(/^(built|developed|implemented|created) /, "built ")
    .replace(/^(reduced|cut|decreased|lowered|slashed) /, "reduced ")
    .replace(/^(increased|raised|boosted) /, "increased ")
    .replace(/\b(largest contentful paint)\b(?: \(lcp\))?/g, "lcp")
    .replace(/(\d) percent\b/g, "$1%");
}

// Keep individual achievements stable when another PDF reorders the bullets.
export function resumeSegments(text: string) {
  return text.split(/[•●▪]|\n\s*[-*]\s+|\n{2,}/u).flatMap((part) => {
    const pieces: string[] = [];
    let rest = part.trim();
    while (rest.length > 900) {
      const space = rest.lastIndexOf(" ", 900);
      const end = space > 450 ? space : 900;
      pieces.push(rest.slice(0, end));
      rest = rest.slice(end).trim();
    }
    if (rest) pieces.push(rest);
    return pieces;
  });
}

export function newResumeChunks<T extends { id: string; content: string }>(
  candidates: T[], existing: { id: string; content: string }[],
) {
  const seen = new Set(existing.flatMap(({ content }) =>
    [content, ...resumeSegments(content)].map(normalize)));
  const ids = new Set(existing.map(({ id }) => id));
  return candidates.flatMap((chunk) => {
    const key = normalize(chunk.content);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    const base = "resume-pdf-" + createHash("sha256").update(key).digest("hex").slice(0, 32);
    // An administrator may have edited the text under an earlier content ID.
    let id = base;
    for (let n = 2; ids.has(id); n++) id = base + "-" + n;
    ids.add(id);
    return [{ ...chunk, id }];
  });
}
