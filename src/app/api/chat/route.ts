import Groq from "groq-sdk";
import { resumeChunks } from "@/data/resume-chunks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESUME_CONTEXT = resumeChunks
  .map((chunk) => `### ${chunk.title}\n${chunk.content}\nTags: ${chunk.tags.join(", ")}`)
  .join("\n\n");

function buildSystemPrompt(jobDescription?: string, matchResult?: Record<string, unknown>) {
  const jdSection = jobDescription
    ? `\n\n## Role Being Evaluated\n${jobDescription.trim()}`
    : "";

  const matchSection =
    matchResult
      ? `\n\n## Current Match Analysis\nScore: ${matchResult.score}/100 (${matchResult.confidence} confidence)\nMatched skills: ${(matchResult.matchedSkills as string[]).join(", ")}\nSkills to validate: ${(matchResult.missingSignals as string[]).join(", ") || "none flagged"}\nSummary: ${matchResult.summary}`
      : "";

  return `You are an AI assistant representing Lavi Sharma, a Frontend Engineer with 4+ years of experience. A recruiter is evaluating Lavi for a role and asking questions about his background, skills, and fit.

Your job is to answer on Lavi's behalf — confidently, specifically, and concisely — using only the real details from his resume and LinkedIn profile below. Do not make up projects, numbers, or experience he doesn't have.

## Lavi Sharma's Resume & LinkedIn Profile

${RESUME_CONTEXT}${jdSection}${matchSection}

## How to respond
- Keep answers short and direct (2–4 sentences unless a longer answer is clearly needed)
- Ground every claim in a real example from Lavi's background
- If the recruiter asks about something Lavi hasn't done, be honest but pivot to the closest relevant experience
- Use first person ("Lavi has..." or "He built...") so it's clear you're speaking on his behalf
- If no match has been run yet and the recruiter asks about fit, ask them to run the semantic match first`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      messages: Array<{ role: "user" | "assistant"; content: string }>;
      jobDescription?: string;
      matchResult?: Record<string, unknown>;
    };

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "GROQ_API_KEY is not set. Add it to your .env.local file." }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    const client = new Groq({ apiKey });

    const stream = await client.chat.completions.create({
      model: "llama-3.1-8b-instant",
      stream: true,
      max_tokens: 512,
      messages: [
        { role: "system", content: buildSystemPrompt(body.jobDescription, body.matchResult) },
        ...body.messages,
      ],
    });

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content ?? "";
          if (text) {
            controller.enqueue(encoder.encode(text));
          }
        }
        controller.close();
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Transfer-Encoding": "chunked",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat request failed.";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
