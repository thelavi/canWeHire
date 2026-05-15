import { NextResponse } from "next/server";
import {
  buildResult,
  extractSkills,
  parseResumeSections,
} from "@/lib/matching";
import { resumeTextForMatching } from "@/data/resume-chunks";
import { createLocalEmbedding, createLocalEmbeddings, getEmbeddingModelName } from "@/lib/local-embeddings";
import {
  isSupabaseVectorStoreConfigured,
  matchesToSections,
  searchResumeChunks,
} from "@/lib/supabase-vector-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      jobDescription?: string;
      resumeText?: string;
    };

    const jobDescription = body.jobDescription?.trim() ?? "";

    if (jobDescription.length < 80) {
      return NextResponse.json(
        { error: "Paste a fuller job description before scoring." },
        { status: 400 },
      );
    }

    const jobEmbedding = await createLocalEmbedding(jobDescription);

    if (!body.resumeText && isSupabaseVectorStoreConfigured()) {
      const matches = await searchResumeChunks(jobEmbedding);

      if (matches?.length) {
        return NextResponse.json(
          buildVectorStoreResult(jobDescription, matchesToSections(matches)),
        );
      }
    }

    const resumeSections = parseResumeSections(body.resumeText ?? resumeTextForMatching);
    const sectionEmbeddings = await createLocalEmbeddings(
      resumeSections.map((section) => section.text),
    );

    return NextResponse.json(
      buildResult(
        jobDescription,
        resumeSections,
        jobEmbedding,
        sectionEmbeddings,
        `${getEmbeddingModelName()} local embeddings`,
      ),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to score this role.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function buildVectorStoreResult(
  jobDescription: string,
  sections: Array<{ title: string; text: string; score: number }>,
) {
  const resumeSkills = extractSkills(sections.map((section) => section.text).join(" "));
  const jobSkills = extractSkills(jobDescription);
  const matchedSkills = jobSkills.filter((skill) => resumeSkills.includes(skill));
  const missingSignals = jobSkills
    .filter((skill) => !resumeSkills.includes(skill))
    .slice(0, 6)
    .map(formatSkill);
  const weightedScore = Math.round(
    sections.slice(0, 3).reduce((sum, section, index) => {
      const weights = [0.5, 0.3, 0.2];
      return sum + section.score * weights[index];
    }, 0),
  );
  const skillBoost = jobSkills.length ? Math.round((matchedSkills.length / jobSkills.length) * 12) : 4;
  const score = Math.max(1, Math.min(99, weightedScore + skillBoost));
  const confidence = score >= 78 ? "High" : score >= 58 ? "Medium" : "Low";

  return {
    score,
    confidence,
    model: `${getEmbeddingModelName()} local embeddings + Supabase pgvector`,
    summary:
      score >= 78
        ? `Strong fit. Supabase pgvector returned high-similarity resume evidence for ${formatList(matchedSkills)}.`
        : `Review fit. Supabase pgvector found partial resume evidence; validate ${formatList(missingSignals)}.`,
    matchedSkills: matchedSkills.map(formatSkill),
    missingSignals,
    sections,
  };
}

function formatList(items: string[]) {
  return items.length ? items.slice(0, 4).map(formatSkill).join(", ") : "the role requirements";
}

function formatSkill(skill: string) {
  const displayNames: Record<string, string> = {
    ai: "AI",
    api: "API",
    css: "CSS",
    crm: "CRM",
    html: "HTML",
    javascript: "JavaScript",
    llm: "LLM",
    nextjs: "Next.js",
    "next.js": "Next.js",
    openai: "OpenAI",
    rag: "RAG",
    rest: "REST",
    typescript: "TypeScript",
  };

  return displayNames[skill.toLowerCase()] ?? skill.charAt(0).toUpperCase() + skill.slice(1);
}
