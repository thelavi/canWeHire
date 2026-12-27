import { NextResponse } from "next/server";
import {
  buildResult,
  buildKeywordResult,
  extractSkills,
  parseResumeSections,
} from "@/lib/matching";
import { loadResumeKnowledge } from "@/lib/resume-knowledge";
import { resumeTextForMatching } from "@/data/resume-chunks";
import { createLocalEmbedding, createLocalEmbeddings, getEmbeddingModelName } from "@/lib/local-embeddings";
import {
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
    }
    if (!body || typeof body !== "object" ||
        !("jobDescription" in body) || typeof body.jobDescription !== "string" ||
        ("resumeText" in body && typeof body.resumeText !== "string")) {
      return NextResponse.json({ error: "Invalid match inputs." }, { status: 400 });
    }
    const jobDescription = body.jobDescription.trim().slice(0, MAX_JD_CHARS);
    const providedResume = "resumeText" in body ? body.resumeText as string : undefined;
    if (providedResume !== undefined && !providedResume.trim()) {
      return NextResponse.json({ error: "Provide a resume before scoring." }, { status: 400 });
    }
    // Older clients sent the entire unchanged demo resume with every request.
    const resumeText = providedResume === resumeTextForMatching
      ? undefined
      : providedResume?.slice(0, MAX_RESUME_CHARS);

    if (jobDescription.length < 80) {
      return NextResponse.json(
        { error: "Paste a fuller job description before scoring." },
        { status: 400 },
      );
    }

    const knowledge = resumeText
      ? { sections: parseResumeSections(resumeText), stored: false }
      : await loadResumeKnowledge().catch(() => null);
    if (!knowledge) {
      return NextResponse.json({ error: "Saved resume unavailable. Retry or upload a resume." }, { status: 503 });
    }
    const resumeSections = knowledge.sections;

    try {
      const jobEmbedding = await createLocalEmbedding(jobDescription);

      if (knowledge.stored) {
        try {
          const matches = await searchResumeChunks(jobEmbedding);
          if (matches?.length) {
            const indexedResume = resumeSections.map(section => section.text).join("\n");
            return NextResponse.json(
              buildVectorStoreResult(jobDescription, matchesToSections(matches), indexedResume),
            );
          }
        } catch {
          // Missing migration, paused database, or stale index: match directly.
          console.warn("Indexed resume search unavailable; using in-process ranking");
        }
      }

      const sectionEmbeddings = await createLocalEmbeddings(
        resumeSections.map((section) => section.text),
        { cache: !resumeText && !knowledge.stored },
      );
      return NextResponse.json(
        buildResult(
          jobDescription,
          resumeSections,
          jobEmbedding,
          sectionEmbeddings,
          `${getEmbeddingModelName()} embeddings + cosine similarity`,
        ),
      );
    } catch {
      console.warn("Semantic inference unavailable; using keyword fallback");
      return NextResponse.json(buildKeywordResult(jobDescription, resumeSections));
    }
  } catch {
    return NextResponse.json({ error: "Unable to score this role." }, { status: 500 });
  }
}

function buildVectorStoreResult(
  jobDescription: string,
  sections: Array<{ title: string; text: string; score: number }>,
  fullResumeText: string,
) {
  const resumeSkills = extractSkills(fullResumeText);
  const jobSkills = extractSkills(jobDescription);
  const matchedSkills = jobSkills.filter((skill) => resumeSkills.includes(skill));
  const missingSignals = jobSkills
    .filter((skill) => !resumeSkills.includes(skill))
    .slice(0, 6)
    .map(formatSkill);
  const topSections = sections.slice(0, 3);
  const weights = [0.5, 0.3, 0.2].slice(0, topSections.length);
  const sumWeights = weights.reduce((sum, weight) => sum + weight, 0);
  const weightedScore = Math.round(topSections.reduce(
    (sum, section, index) => sum + section.score * weights[index] / sumWeights, 0,
  ));
  const preferredStart = jobDescription.search(/\b(nice to have|preferred|bonus|plus)\b/i);
  const requiredSkills = preferredStart >= 0 ? extractSkills(jobDescription.slice(0, preferredStart)) : jobSkills;
  const preferredSkills = preferredStart >= 0 ? extractSkills(jobDescription.slice(preferredStart)) : [];
  const requiredMatched = requiredSkills.filter((skill) => resumeSkills.includes(skill)).length;
  const preferredMatched = preferredSkills.filter((skill) => resumeSkills.includes(skill)).length;
  const requiredCoverage = requiredSkills.length ? requiredMatched / requiredSkills.length : 1;
  const preferredCoverage = preferredSkills.length ? preferredMatched / preferredSkills.length : 1;
  let score = Math.round(weightedScore * 0.6 + requiredCoverage * 25 + preferredCoverage * 5 + 10);
  if (requiredSkills.length - requiredMatched >= 2) score = Math.min(score, 75);
  score = Math.max(1, Math.min(99, score));
  const confidence = score >= 78 ? "High" : score >= 58 ? "Medium" : "Low";

  return {
    score,
    confidence,
    model: `${getEmbeddingModelName()} embeddings + Supabase pgvector`,
    summary:
      score >= 78
        ? `Strong fit. Supabase pgvector returned high-similarity resume evidence for ${formatList(matchedSkills)}.`
        : `Review fit. Supabase pgvector found partial resume evidence; validate ${formatList(missingSignals)}.`,
    matchedSkills: matchedSkills.map(formatSkill),
    missingSignals,
    requiredMatched,
    requiredTotal: requiredSkills.length,
    preferredMatched,
    preferredTotal: preferredSkills.length,
    sections,
  };
}

function formatList(items: string[]) {
  return items.length ? items.slice(0, 4).map(formatSkill).join(", ") : "the role requirements";
}

function formatSkill(skill: string) {
  const displayNames: Record<string, string> = {
    "spring boot": "Spring Boot",
    "spring mvc": "Spring MVC",
    "spring security": "Spring Security",
    jpa: "JPA",
    junit: "JUnit",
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
