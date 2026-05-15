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
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_JD_CHARS = 8000;
const MAX_RESUME_CHARS = 20000;
const MATCH_RATE_LIMIT = { limit: 30, windowMs: 5 * 60 * 1000 };

export async function POST(request: Request) {
  try {
    const clientKey = getClientKey(request);
    const rate = checkRateLimit(`match:${clientKey}`, MATCH_RATE_LIMIT);

    if (!rate.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Rate limit exceeded. Slow down and try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSeconds),
            "X-RateLimit-Limit": String(MATCH_RATE_LIMIT.limit),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(Math.ceil(rate.resetAt / 1000)),
          },
        },
      );
    }

    const body = (await request.json()) as {
      jobDescription?: string;
      resumeText?: string;
    };

    const jobDescription = (body.jobDescription?.trim() ?? "").slice(0, MAX_JD_CHARS);
    const resumeText = body.resumeText
      ? body.resumeText.slice(0, MAX_RESUME_CHARS)
      : undefined;

    if (jobDescription.length < 80) {
      return NextResponse.json(
        { error: "Paste a fuller job description before scoring." },
        { status: 400 },
      );
    }

    const jobEmbedding = await createLocalEmbedding(jobDescription);

    if (!resumeText && isSupabaseVectorStoreConfigured()) {
      const matches = await searchResumeChunks(jobEmbedding);

      if (matches?.length) {
        return NextResponse.json(
          buildVectorStoreResult(jobDescription, matchesToSections(matches)),
        );
      }
    }

    const resumeSections = parseResumeSections(resumeText ?? resumeTextForMatching);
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
