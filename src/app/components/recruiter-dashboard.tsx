"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  extractCandidateName,
  extractSkills,
  parseResumeSections,
  type MatchResult,
} from "@/lib/matching";
import { ResumeUploadModal } from "./resume-upload-modal";

type UploadedSource = {
  kind: "resume" | "linkedin";
  fileName: string;
  pages: number;
  chars: number;
  text: string;
};

type ChatMessage = {
  role: "recruiter" | "assistant";
  content: string;
};

function renderChatContent(content: string) {
  return content.split("\n").map((line, index) => {
    const isBullet = line.trim().startsWith("-");
    const text = isBullet ? line.trim().replace(/^-\s*/, "") : line;
    const parts = text.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) =>
      part.startsWith("**") && part.endsWith("**")
        ? <strong key={partIndex}>{part.slice(2, -2)}</strong>
        : part,
    );
    return (
      <span key={index}>
        {isBullet ? <span className="mr-1">•</span> : null}
        {parts}
        {index < content.split("\n").length - 1 ? <br /> : null}
      </span>
    );
  });
}

export function RecruiterDashboard({ profile }: {
  profile: { count: number; skills: string[]; stored: boolean } | null;
}) {
  const [jobDescription, setJobDescription] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadedSources, setUploadedSources] = useState<UploadedSource[]>([]);

  function applyUpload(combinedText: string, sources: UploadedSource[]) {
    setResumeText(combinedText);
    setUploadedSources(sources);
    setResult(null);
  }

  function resetToDefaultResume() {
    setResumeText("");
    setUploadedSources([]);
    setResult(null);
  }

  const parsedResume = useMemo(
    () => resumeText.trim() ? parseResumeSections(resumeText) : [], [resumeText],
  );
  const resumeSkills = useMemo(() => extractSkills(resumeText), [resumeText]);
  const jobSkills = useMemo(() => extractSkills(jobDescription), [jobDescription]);
  const isCustomResume = Boolean(resumeText.trim());
  const candidateName = useMemo(
    () => (isCustomResume ? extractCandidateName(resumeText) ?? "the candidate" : "Lavi"),
    [isCustomResume, resumeText],
  );
  const wordCount = useMemo(
    () => jobDescription.trim().split(/\s+/).filter(Boolean).length,
    [jobDescription],
  );

  async function scoreRole() {
    setError("");
    setResult(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobDescription, ...(isCustomResume ? { resumeText } : {}) }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to score this role.");
      }

      setResult(payload);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unable to score this role.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="warm-dashboard min-h-screen bg-[#f5ede3] text-[#3b2118]">
      <div className="border-b border-[#dfe4ec] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#64748b]">
              Recruiter AI Platform
            </p>
            <h1 className="text-2xl font-semibold tracking-normal text-[#111827]">
              CanWeHire match workspace
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-[#475569]">
            <StatusPill label={`${wordCount} JD words`} />
            <StatusPill label={`${isCustomResume ? parsedResume.length : profile?.count ?? 0} resume sections`} />
            <StatusPill
              label={
                uploadedSources.length > 0
                  ? `Custom: ${uploadedSources.map((s) => s.kind).join(" + ")}`
                  : result?.model.startsWith("Keyword")
                    ? "Keyword matching (fallback)"
                    : isCustomResume ? "Custom resume" : "Embeddings + semantic search"
              }
              emphasis
            />
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              disabled={isLoading}
              className="rounded-md bg-[#176b5d] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-[#115449]"
            >
              {uploadedSources.length > 0 ? "Change resume" : "Try your resume"}
            </button>
            {isCustomResume ? (
              <button
                type="button"
                onClick={resetToDefaultResume}
                disabled={isLoading}
                className="rounded-md border border-[#d8dee8] bg-white px-3 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                Use default resume
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div
        className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:px-8 xl:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.7fr)]"
      >
        <section className="grid gap-5">
          <JobDescriptionPanel
            value={jobDescription}
            onChange={(value) => { setJobDescription(value); setResult(null); }}
            isLoading={isLoading}
            onScore={scoreRole}
          />
          <ResumeParserPanel
            resumeText={resumeText}
            isLoading={isLoading}
            onChange={(value) => { setResumeText(value); setUploadedSources([]); setResult(null); }}
            parsedResume={parsedResume}
            resumeSkills={isCustomResume ? resumeSkills : profile?.skills ?? []}
            defaultLabel={isCustomResume ? null : !profile ? "Stored resume unavailable. Try again or paste a resume." :
              profile.stored ? "Using Lavi’s saved resume and profile" : "Using the demo resume"}
          />
        </section>

        <aside className="grid content-start gap-5">
          <ScorePanel result={result} isLoading={isLoading} />
          {error ? (
            <div className="rounded-lg border border-[#fecaca] bg-[#fff7f7] p-4 text-sm text-[#991b1b]">
              {error}
            </div>
          ) : null}
          <SemanticMatchingPanel result={result} jobSkills={jobSkills} />
          <RecruiterChat
            key={isCustomResume ? "custom:" + resumeText : "default-profile"}
            result={result}
            jobDescription={jobDescription}
            customResumeText={isCustomResume ? resumeText : null}
            candidateName={candidateName}
            isCustomResume={isCustomResume}
          />
        </aside>
      </div>

      <ResumeUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onApply={applyUpload}
      />
    </main>
  );
}

function JobDescriptionPanel({
  value,
  onChange,
  isLoading,
  onScore,
}: {
  value: string;
  onChange: (value: string) => void;
  isLoading: boolean;
  onScore: () => void;
}) {
  return (
    <section className="rounded-lg border border-[#dfe4ec] bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            JD input page
          </p>
          <label htmlFor="job-description" className="text-sm font-semibold text-[#111827]">
            Job description
          </label>
        </div>
        <button
          type="button"
          onClick={onScore}
          disabled={isLoading}
          className="h-10 rounded-md bg-[#176b5d] px-4 text-sm font-semibold text-white transition hover:bg-[#115449] disabled:cursor-not-allowed disabled:bg-[#94a3b8]"
        >
          {isLoading ? "Scoring..." : "Run semantic match"}
        </button>
      </div>
      <textarea
        id="job-description"
        disabled={isLoading}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-[330px] w-full resize-y rounded-md border border-[#cfd7e3] bg-[#fbfcfe] p-4 text-sm leading-6 outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
        placeholder={`Paste a job description here. Example:\n\nSenior Frontend Engineer\nWe are hiring a frontend engineer to build recruiter workflows and AI-assisted scoring. Requires React, Next.js, TypeScript, accessibility, performance tuning, and experience shipping AI features (embeddings / semantic search).`}
      />
    </section>
  );
}

function ResumeParserPanel({
  resumeText,
  isLoading,
  onChange,
  parsedResume,
  resumeSkills,
  defaultLabel,
}: {
  resumeText: string;
  isLoading: boolean;
  onChange: (value: string) => void;
  parsedResume: Array<{ title: string; text: string }>;
  resumeSkills: string[];
  defaultLabel: string | null;
}) {
  return (
    <section className="rounded-lg border border-[#dfe4ec] bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            Resume parser
          </p>
          <label htmlFor="resume-profile" className="text-sm font-semibold text-[#111827]">
            Candidate resume
          </label>
        </div>
        <span className="text-xs text-[#64748b]">
          {defaultLabel ?? "Using your custom resume"}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <textarea
          id="resume-profile"
          disabled={isLoading}
          value={resumeText}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-[260px] w-full resize-y rounded-md border border-[#cfd7e3] bg-[#fbfcfe] p-4 text-sm leading-6 outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
          placeholder="Paste a different resume here to override the default profile."
        />
        <div className="grid content-start gap-3">
          {!defaultLabel && <div className="rounded-md border border-[#e1e7f0] bg-[#fbfcfe] p-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
              Parsed sections
            </h3>
            <div className="mt-3 grid max-h-[164px] gap-2 overflow-auto pr-1">
              {parsedResume.map((section, index) => (
                <div key={index} className="rounded-md bg-white p-2">
                  <p className="text-xs font-semibold text-[#111827]">{section.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#64748b]">
                    {section.text}
                  </p>
                </div>
              ))}
            </div>
          </div>}
          <SignalList
            title="Detected resume skills"
            items={resumeSkills.map(formatSkill)}
            emptyText="No known skills detected yet"
            tone="neutral"
          />
        </div>
      </div>
    </section>
  );
}

function ScorePanel({
  result,
  isLoading,
}: {
  result: MatchResult | null;
  isLoading: boolean;
}) {
  const score = result?.score ?? 0;

  return (
    <section className="rounded-lg border border-[#dfe4ec] bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#111827]">Match score</h2>
          <p className="mt-1 text-xs text-[#64748b]">
            {result ? "Resume evidence and skills analysis" : "Awaiting semantic match"}
          </p>
        </div>
        <span className="rounded-md border border-[#d8dee8] px-2.5 py-1 text-xs font-semibold text-[#475569]">
          {result?.confidence ?? "Pending"}
        </span>
      </div>

      <div className="mt-6 flex items-end gap-4">
        <div className="text-6xl font-semibold tracking-normal text-[#111827]">
          {isLoading ? "--" : score}
        </div>
        <div className="pb-2 text-sm font-medium text-[#64748b]">/ 100</div>
      </div>

      <div className="mt-4 h-3 overflow-hidden rounded-full bg-[#e5eaf1]">
        <div
          className="h-full rounded-full bg-[#176b5d] transition-all"
          style={{ width: `${score}%` }}
        />
      </div>

      <p className="mt-5 text-sm leading-6 text-[#475569]">
        {result?.summary ?? "Paste a JD, confirm resume parsing, then run semantic matching."}
      </p>
      {result ? (
        <div className="mt-4 rounded-md border border-[#e1e7f0] bg-[#f8fafc] p-3 text-xs text-[#475569]">
          <p className="font-semibold text-[#111827]">How this score was calculated</p>
          <p className="mt-1">
            Semantic similarity of the strongest resume sections, plus a skill-coverage adjustment.
          </p>
          <p className="mt-2">
            Skill coverage: {result.matchedSkills.length} matched skill{result.matchedSkills.length === 1 ? "" : "s"}
            {result.matchedSkills.length + result.missingSignals.length > 0
              ? ` of ${result.matchedSkills.length + result.missingSignals.length} detected requirement${result.matchedSkills.length + result.missingSignals.length === 1 ? "" : "s"}`
              : ""}
            {result.missingSignals.length ? ` · ${result.missingSignals.length} skill${result.missingSignals.length === 1 ? "" : "s"} to validate` : " · no missing skill signals"}
          </p>
          {result.requiredTotal !== undefined ? (
            <p className="mt-1">
              Required skills: {result.requiredMatched}/{result.requiredTotal}
              {result.preferredTotal ? ` · Preferred skills: ${result.preferredMatched}/${result.preferredTotal}` : ""}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function SemanticMatchingPanel({
  result,
  jobSkills,
}: {
  result: MatchResult | null;
  jobSkills: string[];
}) {
  return (
    <section className="rounded-lg border border-[#dfe4ec] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            Semantic matching
          </p>
          <h2 className="text-sm font-semibold text-[#111827]">Role-to-resume evidence</h2>
        </div>
        <StatusPill label={result ? "Scored" : "Ready"} emphasis={Boolean(result)} />
      </div>

      <div className="mt-4 grid gap-4">
        <SignalList
          title="Skill overlap section"
          items={(result?.matchedSkills ?? jobSkills.map(formatSkill)).slice(0, 12)}
          emptyText="Run scoring to calculate overlap"
          tone="positive"
        />
        <SignalList
          title="Missing skills section"
          items={result?.missingSignals ?? []}
          emptyText="Missing skills appear after scoring"
          tone="warning"
        />
      </div>

      <div className="mt-5 border-t border-[#e5eaf1] pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
          Ranked resume matches
        </h3>
        <div className="mt-3 grid gap-3">
          {(result?.sections ?? []).map((section, index) => (
            <article
              key={index}
              className="rounded-md border border-[#e1e7f0] bg-[#fbfcfe] p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-[#111827]">{section.title || "Resume evidence"}</h4>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-[#94a3b8]">
                    Lavi Sharma · saved resume
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#176b5d]">{section.score}%</span>
              </div>
              <p className="mt-2 line-clamp-3 text-xs leading-5 text-[#64748b]">{section.text}</p>
            </article>
          ))}
          {!result ? (
            <div className="rounded-md border border-dashed border-[#cfd7e3] p-4 text-sm text-[#64748b]">
              Semantic search results appear after scoring.
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const CHAT_STORAGE_KEY = "canwehire:default-chat-v2";

const defaultGreeting: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I'm Lavi's AI assistant. Ask me anything about his background, skills, or fit for this role.",
};

function buildGreeting(candidateName: string, isCustomResume: boolean): ChatMessage {
  if (!isCustomResume) return defaultGreeting;
  return {
    role: "assistant",
    content: `Hi! I'm ${candidateName}'s AI assistant. Ask me anything about ${candidateName}'s background, skills, or fit for this role.`,
  };
}

function RecruiterChat({
  result,
  jobDescription,
  customResumeText,
  candidateName,
  isCustomResume,
}: {
  result: MatchResult | null;
  jobDescription: string;
  customResumeText: string | null;
  candidateName: string;
  isCustomResume: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildGreeting(candidateName, isCustomResume),
  ]);
  const [isHydrated, setIsHydrated] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Restore browser-only storage after hydration; the initial SSR markup must
  // not depend on localStorage. This one-time update synchronizes external state.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (isCustomResume) return;
    try {
      const stored = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore corrupt storage
    }
    setIsHydrated(true);
  }, [isCustomResume]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // ignore quota errors
    }
  }, [messages, isHydrated]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function clearChat() {
    setMessages([buildGreeting(candidateName, isCustomResume)]);
    if (isCustomResume) return;
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || isStreaming) return;

    const userMessage: ChatMessage = { role: "recruiter", content: question };
    const apiMessages = [
      ...messages.map((m) => ({
        role: m.role === "recruiter" ? ("user" as const) : ("assistant" as const),
        content: m.content,
      })),
      { role: "user" as const, content: question },
    ];

    setMessages((current) => [
      ...current,
      userMessage,
      { role: "assistant", content: "" },
    ]);
    setDraft("");
    setIsStreaming(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          jobDescription,
          matchResult: result ?? undefined,
          resumeText: customResumeText ?? undefined,
        }),
      });

      if (!response.ok) {
        const payload = await response.json() as { error?: string };
        throw new Error(payload.error ?? "Chat request failed.");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error("No response body.");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((current) => {
          const updated = [...current];
          updated[updated.length - 1] = {
            role: "assistant",
            content: updated[updated.length - 1].content + chunk,
          };
          return updated;
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      setMessages((current) => {
        const updated = [...current];
        updated[updated.length - 1] = { role: "assistant", content: `⚠️ ${message}` };
        return updated;
      });
    } finally {
      setIsStreaming(false);
    }
  }

  return (
    <section className="rounded-lg border border-[#dfe4ec] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            AI chat
          </p>
          <h2 className="text-sm font-semibold text-[#111827]">Ask Lavi&apos;s assistant</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearChat}
            disabled={isStreaming || messages.length <= 1}
            className="rounded-md border border-[#d8dee8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-[#f1f5f9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear
          </button>
          <StatusPill label={result ? "Match-aware" : "Resume-aware"} emphasis={Boolean(result)} />
        </div>
      </div>

      <div className="mt-4 flex max-h-[340px] flex-col gap-3 overflow-auto rounded-md border border-[#e1e7f0] bg-[#fbfcfe] p-3">
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={
              message.role === "assistant"
                ? "max-w-[92%] rounded-md border border-[#d8dee8] bg-white p-3 text-sm leading-6 text-[#475569]"
                : "ml-auto max-w-[92%] rounded-md bg-[#176b5d] p-3 text-sm leading-6 text-white"
            }
          >
            {message.content ? (message.role === "assistant" ? renderChatContent(message.content) : message.content) : (
              <span className="inline-flex items-center gap-1 text-[#94a3b8]">
                <span className="animate-pulse">●</span>
                <span className="animate-pulse delay-75">●</span>
                <span className="animate-pulse delay-150">●</span>
              </span>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={isStreaming}
          className="min-w-0 flex-1 rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6] disabled:opacity-60"
          placeholder={isStreaming ? "Lavi's assistant is typing…" : "Ask about his background, skills, or fit…"}
        />
        <button
          type="submit"
          disabled={isStreaming || !draft.trim()}
          className="h-10 rounded-md bg-[#111827] px-4 text-sm font-semibold text-white transition hover:bg-[#263244] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}

function SignalList({
  title,
  items,
  emptyText,
  tone,
}: {
  title: string;
  items: string[];
  emptyText: string;
  tone: "positive" | "neutral" | "warning";
}) {
  const classes = {
    positive: "border-[#b9dfd7] bg-[#eefaf6] text-[#176b5d]",
    neutral: "border-[#d8dee8] bg-[#f8fafc] text-[#475569]",
    warning: "border-[#f6d7aa] bg-[#fff8ed] text-[#8a520b]",
  };

  return (
    <div className="rounded-md border border-[#e1e7f0] bg-[#fbfcfe] p-3">
      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
        {title}
      </h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.length ? (
          items.map((item) => (
            <span
              key={item}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${classes[tone]}`}
            >
              {item}
            </span>
          ))
        ) : (
          <span className="text-xs text-[#64748b]">{emptyText}</span>
        )}
      </div>
    </div>
  );
}

function StatusPill({ label, emphasis = false }: { label: string; emphasis?: boolean }) {
  return (
    <span
      className={
        emphasis
          ? "rounded-md border border-[#c8d7ee] bg-[#eef6ff] px-3 py-2 text-sm text-[#1d4f91]"
          : "rounded-md border border-[#d8dee8] bg-[#f8fafc] px-3 py-2 text-sm text-[#475569]"
      }
    >
      {label}
    </span>
  );
}


function formatSkill(skill: string) {
  const normalized = skill.toLowerCase();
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

  return displayNames[normalized] ?? skill.charAt(0).toUpperCase() + skill.slice(1);
}
