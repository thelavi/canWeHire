export type MatchSection = {
  title: string;
  text: string;
};

export type MatchResult = {
  score: number;
  confidence: "High" | "Medium" | "Low";
  summary: string;
  model: string;
  matchedSkills: string[];
  missingSignals: string[];
  requiredMatched?: number;
  requiredTotal?: number;
  preferredMatched?: number;
  preferredTotal?: number;
  sections: Array<MatchSection & { score: number }>;
};

const defaultResumeSections: MatchSection[] = [
  {
    title: "Frontend engineering",
    text: "Builds production React, Next.js, TypeScript, and design-system interfaces with responsive layouts, accessibility, performance profiling, and reusable component architecture.",
  },
  {
    title: "AI product development",
    text: "Ships AI-assisted workflows, prompt design, API integrations, semantic search prototypes, embeddings-based retrieval, scoring interfaces, and evaluation loops for applied product features.",
  },
  {
    title: "Platform collaboration",
    text: "Works across product, design, backend, analytics, and QA teams. Owns requirements breakdown, technical planning, code review, incident debugging, and release hygiene.",
  },
  {
    title: "Business systems",
    text: "Experience with dashboards, campaign tooling, CRM-style workflows, data-heavy tables, user segmentation, reporting, experimentation, and operational frontend systems.",
  },
];

const skillLexicon = [
  // Core languages
  "typescript",
  "javascript",
  "java",
  "python",
  "sql",
  // Frameworks / runtime
  "react",
  "react native",
  "next.js",
  "nextjs",
  "node",
  "nestjs",
  "spring boot",
  "spring mvc",
  "spring security",
  "hibernate",
  "jpa",
  "microservices",
  "maven",
  "gradle",
  "junit",
  "express",
  // Styling
  "tailwind",
  "css",
  "css modules",
  "sass",
  "less",
  "styled-components",
  "emotion",
  "html",
  // State / data
  "redux",
  "redux toolkit",
  "redux-saga",
  "zustand",
  "jotai",
  "recoil",
  "mobx",
  "tanstack",
  "react-query",
  "swr",
  "react-hook-form",
  "formik",
  "zod",
  "yup",
  // APIs
  "api",
  "rest",
  "graphql",
  "apollo",
  "urql",
  "websocket",
  "websockets",
  "sse",
  // Build / tooling / arch
  "vite",
  "webpack",
  "turbopack",
  "nx",
  "monorepo",
  "micro-frontend",
  "module federation",
  "ssr",
  "ssg",
  "isr",
  "edge functions",
  // Testing
  "testing",
  "jest",
  "vitest",
  "playwright",
  "cypress",
  "react testing library",
  "storybook",
  // CI/CD / infra
  "ci/cd",
  "github actions",
  "jenkins",
  "docker",
  "kubernetes",
  "codepush",
  "vercel",
  "netlify",
  // Auth / security
  "oauth",
  "sso",
  "jwt",
  "azure ad",
  // Observability
  "datadog",
  "sentry",
  "prometheus",
  "observability",
  // Performance
  "performance",
  "core web vitals",
  "lcp",
  "fcp",
  "cls",
  "lighthouse",
  // i18n / a11y
  "accessibility",
  "wcag",
  "aria",
  "i18n",
  "internationalization",
  "localization",
  // Feature flags / experimentation
  "feature flags",
  "unleash",
  "growthbook",
  "a/b testing",
  "experimentation",
  // Databases / data infra
  "postgres",
  "postgresql",
  "mongodb",
  "mysql",
  "redis",
  "elasticsearch",
  "kafka",
  "supabase",
  "pgvector",
  // Cloud
  "aws",
  "gcp",
  "azure",
  // AI / ML
  "ai",
  "llm",
  "rag",
  "prompt",
  "openai",
  "anthropic",
  "claude",
  "embeddings",
  "semantic search",
  "vector",
  "vector search",
  "fine-tuning",
  // Design / collab
  "figma",
  "design system",
  "design tokens",
  "github copilot",
  "cursor",
  // Domain
  "dashboard",
  "analytics",
  "crm",
  "fintech",
  "martech",
  "product",
  "backend",
  "frontend",
];

const stopWords = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "into",
  "is",
  "it",
  "of",
  "on",
  "or",
  "our",
  "that",
  "the",
  "their",
  "this",
  "to",
  "with",
  "you",
  "your",
]);

export function parseResumeSections(resumeText: string): MatchSection[] {
  const trimmed = resumeText.trim();

  if (!trimmed) {
    return defaultResumeSections;
  }

  const paragraphs = trimmed
    .split(/\n{2,}|(?=\n[A-Z][A-Za-z ,/&+-]{2,}:)/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (paragraphs.length <= 1) {
    return [{ title: "Resume profile", text: trimmed }];
  }

  return paragraphs.slice(0, 32).map((part, index) => {
    const headingMatch = part.match(/^([A-Za-z][A-Za-z ,/&+-]{2,}):\s*([\s\S]*)$/);

    if (headingMatch) {
      return {
        title: headingMatch[1].trim(),
        text: headingMatch[2].trim(),
      };
    }

    return {
      title: `Resume signal ${index + 1}`,
      text: part,
    };
  });
}

export function lexicalEmbedding(text: string): number[] {
  const tokens = tokenize(text);
  const bucketCount = 64;
  const vector = new Array(skillLexicon.length + bucketCount).fill(0);

  skillLexicon.forEach((skill, index) => {
    const pattern = new RegExp(`\\b${escapeRegex(skill).replace("\\ ", "\\s+")}\\b`, "i");
    if (pattern.test(text)) {
      vector[index] = 2;
    }
  });

  tokens.forEach((token) => {
    const bucket = hashToken(token) % 64;
    vector[skillLexicon.length + bucket] += 1;
  });

  const tokenCounts = new Map<string, number>();
  tokens.forEach((token) => {
    tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
  });

  const importantTerms = Array.from(tokenCounts.entries())
    .filter(([token]) => token.length > 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  const semanticScore = importantTerms.reduce((sum, [token, count]) => {
    return sum + count * (1 + (hashToken(token) % 13) / 20);
  }, 0);

  vector[skillLexicon.length] += semanticScore;

  return normalize(vector);
}

export function cosineSimilarity(a: number[], b: number[]) {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let aMagnitude = 0;
  let bMagnitude = 0;

  for (let index = 0; index < length; index += 1) {
    dot += a[index] * b[index];
    aMagnitude += a[index] * a[index];
    bMagnitude += b[index] * b[index];
  }

  if (!aMagnitude || !bMagnitude) {
    return 0;
  }

  return dot / (Math.sqrt(aMagnitude) * Math.sqrt(bMagnitude));
}

export function extractCandidateName(text: string): string | null {
  const lines = text
    .trim()
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6);

  const namePattern =
    /^([A-Z][a-zA-Z'-]+(?:\s+(?:[A-Z][a-zA-Z'-]+|[A-Z]\.))(?:\s+[A-Z][a-zA-Z'-]+)?)/;

  for (const line of lines) {
    const head = line.split(/[|·•@]|\s{2,}/)[0]?.trim() ?? "";
    const match = namePattern.exec(head);
    if (match) return match[1];
  }
  return null;
}

export function extractSkills(text: string) {
  const lowerText = text.toLowerCase()
    .replace(/\bhtml5\b/g, "html")
    .replace(/\bcss3\b/g, "css")
    .replace(/\breact\.js\b|\breactjs\b/g, "react")
    .replace(/\bnode\.js\b|\bnodejs\b/g, "node")
    .replace(/\bspring[-\s]*boot\b/g, "spring boot");

  return skillLexicon
    .filter((skill) => {
      const pattern = new RegExp(`\\b${escapeRegex(skill).replace("\\ ", "[-\\s]+")}\\b`, "i");
      return pattern.test(lowerText);
    })
    .map((skill) => (skill === "nextjs" ? "next.js" : skill))
    .filter((skill, index, array) => array.indexOf(skill) === index);
}

export function buildResult(
  jobDescription: string,
  resumeSections: MatchSection[],
  jobEmbedding: number[],
  sectionEmbeddings: number[][],
  model: string,
): MatchResult {
  const scoredSections = resumeSections
    .map((section, index) => ({
      ...section,
      score: scoreSection(jobDescription, section.text, cosineSimilarity(jobEmbedding, sectionEmbeddings[index])),
    }))
    .sort((a, b) => b.score - a.score);

  const resumeSkills = extractSkills(resumeSections.map((section) => section.text).join(" "));
  const jobSkills = extractSkills(jobDescription);
  const matchedSkills = jobSkills.filter((skill) => resumeSkills.includes(skill));
  const preferredStart = jobDescription.search(/\b(nice to have|preferred|bonus|plus)\b/i);
  const requiredJobSkills = preferredStart >= 0
    ? extractSkills(jobDescription.slice(0, preferredStart))
    : jobSkills;
  const preferredJobSkills = preferredStart >= 0
    ? extractSkills(jobDescription.slice(preferredStart))
    : [];
  const requiredMatched = requiredJobSkills.filter((skill) => resumeSkills.includes(skill)).length;
  const preferredMatched = preferredJobSkills.filter((skill) => resumeSkills.includes(skill)).length;
  const missingSignals = jobSkills
    .filter((skill) => !resumeSkills.includes(skill))
    .slice(0, 6)
    .map((skill) => titleCase(skill));

  const topSections = scoredSections.slice(0, 3);
  const rawWeights = [0.5, 0.3, 0.2].slice(0, topSections.length);
  const totalWeight = rawWeights.reduce((sum, weight) => sum + weight, 0);
  const weightedScore = Math.round(
    topSections.reduce((sum, section, index) => {
      const normalizedWeight = rawWeights[index] / totalWeight;
      return sum + section.score * normalizedWeight;
    }, 0),
  );

  const requiredCoverage = requiredJobSkills.length ? requiredMatched / requiredJobSkills.length : 1;
  const preferredCoverage = preferredJobSkills.length ? preferredMatched / preferredJobSkills.length : 1;
  let score = Math.round(weightedScore * 0.6 + requiredCoverage * 25 + preferredCoverage * 5 + 10);
  if (requiredJobSkills.length - requiredMatched >= 2) score = Math.min(score, 75);
  score = Math.max(1, Math.min(99, score));
  const confidence = score >= 78 ? "High" : score >= 58 ? "Medium" : "Low";

  return {
    score,
    confidence,
    model,
    summary: buildSummary(score, matchedSkills, missingSignals),
    matchedSkills: matchedSkills.map(titleCase),
    missingSignals,
    requiredMatched,
    requiredTotal: requiredJobSkills.length,
    preferredMatched,
    preferredTotal: preferredJobSkills.length,
    sections: scoredSections.slice(0, 4),
  };
}

/** An explicit, deterministic fallback, not a substitute semantic model. */
export function buildKeywordResult(
  jobDescription: string,
  resumeSections: MatchSection[],
): MatchResult {
  const jobSkills = extractSkills(jobDescription);
  const resumeText = resumeSections.map((section) => section.text).join("\n");
  const resumeSkills = extractSkills(resumeText);
  const matchedSkills = jobSkills.filter((skill) => resumeSkills.includes(skill));
  const missingSignals = jobSkills
    .filter((skill) => !resumeSkills.includes(skill))
    .slice(0, 6)
    .map(titleCase);
  const preferredStart = jobDescription.search(/\b(nice to have|preferred|bonus|plus)\b/i);
  const requiredSkills = preferredStart >= 0 ? extractSkills(jobDescription.slice(0, preferredStart)) : jobSkills;
  const preferredSkills = preferredStart >= 0 ? extractSkills(jobDescription.slice(preferredStart)) : [];
  const requiredMatched = requiredSkills.filter((skill) => resumeSkills.includes(skill)).length;
  const preferredMatched = preferredSkills.filter((skill) => resumeSkills.includes(skill)).length;

  const terms = new Set(tokenize(jobDescription).filter((term) => term.length > 2));
  function keywordCoverage(text: string) {
    const words = new Set(tokenize(text));
    return terms.size
      ? Array.from(terms).filter((term) => words.has(term)).length / terms.size
      : 0;
  }
  function coverage(text: string, skills: string[]) {
    const keywordScore = keywordCoverage(text);
    return jobSkills.length
      ? 0.7 * (jobSkills.filter((skill) => skills.includes(skill)).length / jobSkills.length) +
          0.3 * keywordScore
      : keywordScore;
  }
  const score = Math.min(99, Math.round(coverage(resumeText, resumeSkills) * 100));
  const sections = resumeSections
    .map((section) => ({
      ...section,
      score: Math.min(99, Math.round(coverage(section.text, extractSkills(section.text)) * 100)),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  return {
    score,
    confidence: "Low",
    model: "Keyword matching (fallback — not semantic)",
    summary: "Semantic inference is temporarily unavailable. This estimate uses exact skill and word overlap; validate the evidence manually.",
    matchedSkills: matchedSkills.map(titleCase),
    missingSignals,
    requiredMatched,
    requiredTotal: requiredSkills.length,
    preferredMatched,
    preferredTotal: preferredSkills.length,
    sections,
  };
}

function buildSummary(score: number, matchedSkills: string[], missingSignals: string[]) {
  if (score >= 78) {
    return `Strong fit. The resume has direct overlap with ${formatList(matchedSkills)} and should be prioritized for recruiter review.`;
  }

  if (score >= 58) {
    if (!missingSignals.length) {
      return `Promising fit. The resume shows useful overlap with ${formatList(matchedSkills)} and has no obvious missing skill signals from the job description.`;
    }

    return `Promising fit. The resume shows useful overlap with ${formatList(matchedSkills)}, but the recruiter should validate ${formatList(missingSignals)}.`;
  }

  return `Partial fit. The resume has limited direct evidence for this role; focus screening on ${formatList(missingSignals)}.`;
}

function formatList(items: string[]) {
  if (!items.length) {
    return "the main role requirements";
  }

  return items.slice(0, 4).map(titleCase).join(", ");
}

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !stopWords.has(token));
}

function scoreSection(jobDescription: string, sectionText: string, semanticSimilarity: number) {
  const semanticScore = semanticSimilarity * 100;
  const jobTerms = new Set(tokenize(jobDescription).filter((token) => token.length > 2));
  const sectionTerms = new Set(tokenize(sectionText).filter((token) => token.length > 2));
  const overlap = Array.from(jobTerms).filter((term) => sectionTerms.has(term));
  const lexicalScore = jobTerms.size ? Math.min(100, (overlap.length / jobTerms.size) * 160) : 0;
  const exactPhraseBoost = skillLexicon.reduce((boost, skill) => {
    const pattern = new RegExp(`\\b${escapeRegex(skill).replace("\\ ", "[-\\s]+")}\\b`, "i");
    return pattern.test(jobDescription) && pattern.test(sectionText) ? boost + 2 : boost;
  }, 0);

  return Math.max(1, Math.min(99, Math.round(semanticScore * 0.72 + lexicalScore * 0.28 + exactPhraseBoost)));
}

function normalize(vector: number[]) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));

  if (!magnitude) {
    return vector;
  }

  return vector.map((value) => value / magnitude);
}

function hashToken(token: string) {
  let hash = 0;
  for (let index = 0; index < token.length; index += 1) {
    hash = (hash * 31 + token.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function titleCase(text: string) {
  const displayNames: Record<string, string> = {
    "spring boot": "Spring Boot",
    "spring mvc": "Spring MVC",
    "spring security": "Spring Security",
    jpa: "JPA",
    junit: "JUnit",
    ai: "AI",
    api: "API",
    aria: "ARIA",
    aws: "AWS",
    "a/b testing": "A/B Testing",
    "azure ad": "Azure AD",
    "ci/cd": "CI/CD",
    cls: "CLS",
    "core web vitals": "Core Web Vitals",
    crm: "CRM",
    css: "CSS",
    "css modules": "CSS Modules",
    "edge functions": "Edge Functions",
    "feature flags": "Feature Flags",
    fcp: "FCP",
    gcp: "GCP",
    "github actions": "GitHub Actions",
    "github copilot": "GitHub Copilot",
    graphql: "GraphQL",
    html: "HTML",
    i18n: "i18n",
    isr: "ISR",
    javascript: "JavaScript",
    jwt: "JWT",
    lcp: "LCP",
    llm: "LLM",
    "micro-frontend": "Micro-frontend",
    "module federation": "Module Federation",
    mongodb: "MongoDB",
    mysql: "MySQL",
    nestjs: "NestJS",
    nextjs: "Next.js",
    "next.js": "Next.js",
    nx: "Nx",
    oauth: "OAuth",
    openai: "OpenAI",
    pgvector: "pgvector",
    postgres: "Postgres",
    postgresql: "PostgreSQL",
    rag: "RAG",
    "react native": "React Native",
    "react-hook-form": "React Hook Form",
    "react-query": "React Query",
    "react testing library": "React Testing Library",
    redux: "Redux",
    "redux toolkit": "Redux Toolkit",
    "redux-saga": "Redux-Saga",
    rest: "REST",
    "semantic search": "Semantic Search",
    sse: "SSE",
    ssg: "SSG",
    sso: "SSO",
    ssr: "SSR",
    "styled-components": "styled-components",
    swr: "SWR",
    tanstack: "TanStack",
    typescript: "TypeScript",
    urql: "urql",
    "vector search": "Vector Search",
    wcag: "WCAG",
    websocket: "WebSocket",
    websockets: "WebSockets",
  };

  const normalized = text.toLowerCase();
  if (displayNames[normalized]) {
    return displayNames[normalized];
  }

  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
