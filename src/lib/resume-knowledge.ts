import { resumeTextForMatching } from "@/data/resume-chunks";
import { extractSkills, parseResumeSections, type MatchSection } from "./matching";
import { isSupabaseVectorStoreConfigured, listResumeChunks } from "./supabase-vector-store";

export async function loadResumeKnowledge() {
  if (!isSupabaseVectorStoreConfigured()) {
    return { stored: false, sections: parseResumeSections(resumeTextForMatching) };
  }
  const rows = await listResumeChunks();
  if (!rows.length) throw new Error("Empty resume index");
  return {
    stored: true,
    sections: rows.map(({ title, content, tags }) => ({
      title,
      text: [title, content, tags.join(", ")].filter(Boolean).join("\n"),
    })),
  };
}

// Send only the skill summary to the public page. The matcher supplies ranked excerpts.
export function resumeSummary(sections: MatchSection[]) {
  return { count: sections.length, skills: extractSkills(sections.map(s => s.text).join("\n")) };
}

export function chatContext(sections: MatchSection[], question: string, jd: string, limit: number) {
  const tokens = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\d+#]+/gu)?.filter(t => t.length > 2) ?? []);
  const query = tokens(question);
  const role = tokens(jd);
  const ranked = sections.map(({ text }) => {
    let score = 0;
    for (const token of tokens(text)) {
      if (query.has(token)) score += role.size + 1;
      if (role.has(token)) score++;
    }
    return { text, score };
  }).sort((a, b) => b.score - a.score);
  return ranked.map(s => s.text).join("\n\n").slice(0, limit);
}
