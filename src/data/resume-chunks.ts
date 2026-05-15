export type ResumeChunk = {
  id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
  contentWithTags?: string;
};

export const resumeChunks: ResumeChunk[] = [
  {
    id: "summary-frontend-engineer",
    title: "Summary - Frontend Engineer",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["frontend", "react", "next.js", "performance", "fintech", "martech"],
    content:
      "Frontend Engineer with 4+ years building React, Next.js, and TypeScript applications across fintech and martech platforms. Specialized in frontend architecture, Core Web Vitals optimization, and scalable UI systems. Reduced LCP by 61%, cut load times by 35%, and accelerated campaign creation by 40% across production platforms.",
  },
  {
    id: "skills-core-frontend",
    title: "Technical Skills - Core Frontend",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["typescript", "next.js", "react", "redux", "graphql", "rest"],
    content:
      "Core frontend skills include TypeScript, Next.js, React, JavaScript, SSR, SSG, Redux Toolkit, GraphQL, REST APIs, HTML5, and CSS3. Comfortable building production interfaces, data-driven workflows, and reusable UI systems.",
  },
  {
    id: "skills-architecture-tooling",
    title: "Technical Skills - Architecture and Tooling",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["design system", "design systems", "micro-frontend", "testing", "ci/cd", "tailwind"],
    content:
      "Architecture and tooling experience includes design systems, micro-frontend architecture, Nx monorepo, CI/CD pipelines, Jest, React Testing Library, Storybook, Tailwind CSS, Git, GitHub Actions, Webpack, Vite, Docker, CodePush, Azure AD, GitHub Copilot, Claude, and Cursor. Backend-adjacent skills include Java, Python, and SQL.",
  },
  {
    id: "brevo-schema-driven-compliance",
    title: "Brevo - Schema-Driven Compliance Platform",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["brevo", "react", "compliance", "schema-driven-ui", "globalization"],
    content:
      "At Brevo, led architecture of a schema-driven React compliance system for global SMS Sender ID registration. The system renders multi-step regulatory forms from backend schemas across 190+ countries, enabling scalable compliance workflows for international SMS operations.",
  },
  {
    id: "brevo-editor-ai-workflows",
    title: "Brevo - Editor Workflows and AI Suggestions",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["brevo", "ai", "rest-api", "feature-flags", "editor"],
    content:
      "At Brevo, replaced regex-based URL detection in the Froala SMS editor with a REST API solution. Integrated AI-powered text suggestions and Unleash feature flags, cutting campaign creation time by 40%. Implemented autosave and multilingual persistence for the WonderPush notification editor in React and TypeScript, reducing content loss across editing workflows in 7+ languages.",
  },
  {
    id: "brevo-modernization-performance",
    title: "Brevo - Modernization, Performance, and Design System",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["brevo", "performance", "storybook", "accessibility", "testing"],
    content:
      "At Brevo, refactored a legacy PHP dashboard to React and TypeScript with RESTful API integration, reducing load time by 35%. Standardized 10+ WCAG-compliant Storybook components into a shared design system used across teams, accelerating delivery by 20%. Improved Core Web Vitals through Lighthouse audits, reducing average LCP by 61% and JavaScript chunks by 66%. Grew automated test coverage by 10-15% with Jest and React Testing Library, and mentored 3-4 junior engineers through pair programming and structured PR reviews.",
  },
  {
    id: "zaggle-invoice-automation",
    title: "Zaggle - Invoice Automation Platform",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["zaggle", "next.js", "redux", "workflow", "fintech"],
    content:
      "At Zaggle Prepaid Ocean Services, developed an Invoice Automation platform using Next.js and Redux Toolkit with complex approval workflows and deterministic state management. The platform reduced manual processing by 60% and was used by 100+ clients.",
  },
  {
    id: "zaggle-auth-api-integrations",
    title: "Zaggle - Authentication, CI/CD, and API Integrations",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["zaggle", "azure-ad", "ci/cd", "api-gateway", "payments"],
    content:
      "At Zaggle, implemented Azure AD SSO across 6+ applications while preserving Next.js SSR and hydration behavior, cutting authentication time by 30%. Coordinated deployments with 3+ teams through CI/CD pipelines. Designed a REST API gateway abstraction with header-based routing for PayU, Razorpay, and Cashfree, integrated across 5+ internal applications.",
  },
  {
    id: "zaggle-mobile-platform",
    title: "Zaggle - Mobile Payments Platform",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["zaggle", "react-native", "nx", "mobile", "payments"],
    content:
      "At Zaggle, built a modular React Native payment platform using Nx monorepo architecture, supporting independent feature delivery across 20+ payment categories and 15+ screens. Ensured cross-browser compatibility and responsive design, optimized mobile delivery with CodePush, and maintained 95%+ crash-free sessions across iOS and Android.",
  },
  {
    id: "cognizant-data-pipelines",
    title: "Cognizant - Data Pipelines and Analytics",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["cognizant", "python", "sql", "analytics", "data-pipelines"],
    content:
      "At Cognizant Technology Solutions, developed Python and SQL data pipelines for enterprise e-commerce analytics dashboards, processing 100+ structured data attributes for the AI and Analytics team.",
  },
  {
    id: "education-jiit",
    title: "Education - JIIT",
    source: "Lavi_Sharma_Resume.pdf",
    tags: ["education", "electronics", "communication-engineering"],
    content:
      "Bachelor of Technology in Electronics and Communication Engineering from Jaypee Institute of Information Technology, Noida. Attended from July 2017 to June 2021.",
  },
  {
    id: "linkedin-profile-top-skills",
    title: "LinkedIn Profile - Top Skills",
    source: "Profile.pdf",
    tags: ["linkedin", "react", "typescript", "javascript", "frontend"],
    content:
      "LinkedIn profile top skills list React.js, TypeScript, and JavaScript. The profile positions Lavi Sharma as an immediate joiner and frontend engineer focused on React, JavaScript, and TypeScript roles.",
  },
  {
    id: "linkedin-profile-summary",
    title: "LinkedIn Profile - Summary",
    source: "Profile.pdf",
    tags: ["linkedin", "frontend", "next.js", "react", "performance", "accessibility"],
    content:
      "Frontend engineer with 4+ years building React, Next.js, and TypeScript apps in fintech and martech. Reduced LCP by 61%, cut load times by 35%, and shipped features used by 100+ enterprise clients. Focused on performance, accessibility, and scalable architecture.",
  },
  {
    id: "linkedin-brevo-compliance-sms",
    title: "LinkedIn Brevo - Compliance and SMS Workflows",
    source: "Profile.pdf",
    tags: ["linkedin", "brevo", "react", "compliance", "sms", "schema-driven-ui"],
    content:
      "At Brevo, contributed to a schema-driven React compliance system for SMS Sender ID registration across 190+ countries. This broadens the resume evidence around regulated messaging workflows, backend-driven forms, and international compliance operations.",
  },
  {
    id: "linkedin-brevo-editor-ai-redux",
    title: "LinkedIn Brevo - Editor, AI, Redux, and Autosave",
    source: "Profile.pdf",
    tags: ["linkedin", "brevo", "rest-api", "ai", "redux", "froala", "wysiwyg", "autosave"],
    content:
      "At Brevo, migrated error-prone regex URL detection in the Froala SMS editor to a REST API solution, eliminating URL-related support tickets. Integrated AI-powered text suggestions that reduced campaign creation time by 40%. Designed Redux architecture for the WonderPush notification editor supporting 5+ languages, integrated the Froala WYSIWYG editor, and managed input handling, state persistence, side effects, and autosave.",
  },
  {
    id: "linkedin-brevo-storybook-testing-mentorship",
    title: "LinkedIn Brevo - Storybook, Testing, and Mentorship",
    source: "Profile.pdf",
    tags: ["linkedin", "brevo", "storybook", "testing", "mentorship", "frontend"],
    content:
      "At Brevo, created and documented 10+ reusable Storybook components, boosting engineering efficiency by 20% and driving cross-team adoption. Increased test coverage by 10-15%, improving stability and reducing production escalations. Mentored junior engineers through pair programming and PR reviews, improving onboarding speed and code quality.",
  },
  {
    id: "linkedin-zaggle-ems-invoice-auth",
    title: "LinkedIn Zaggle - EMS, Invoice Automation, and Azure AD",
    source: "Profile.pdf",
    tags: ["linkedin", "zaggle", "next.js", "azure-ad", "sso", "hrms", "invoice-automation"],
    content:
      "At Zaggle, integrated HRMS APIs into the EMS platform to automate user creation workflows and improve operational efficiency. Built an internal Invoice Automation platform with Next.js, role-based authentication, Azure AD SSO for 100+ clients, and contract management workflows.",
  },
  {
    id: "linkedin-zaggle-payments-integrations",
    title: "LinkedIn Zaggle - Payments and External Integrations",
    source: "Profile.pdf",
    tags: ["linkedin", "zaggle", "react-native", "payments", "bbps", "payu", "razorpay", "codepush", "sftp"],
    content:
      "At Zaggle, developed a React Native bill payment app integrated with BBPS, PayU, and Razorpay, and implemented CodePush for over-the-air updates. Integrated external systems including Cashfree, Repute, and SahiBnk Mitra through a generalized SFTP service using Zaggle Integration Gateway.",
  },
  {
    id: "linkedin-zaggle-mentorship",
    title: "LinkedIn Zaggle - Full-Stack Mentorship",
    source: "Profile.pdf",
    tags: ["linkedin", "zaggle", "mentorship", "frontend", "backend", "code-review"],
    content:
      "At Zaggle, mentored junior engineers in frontend and backend roles through pair programming and PR reviews, adding evidence of cross-functional engineering leadership and team enablement.",
  },
  {
    id: "linkedin-cognizant-analytics",
    title: "LinkedIn Cognizant - Python SQL Analytics Pipelines",
    source: "Profile.pdf",
    tags: ["linkedin", "cognizant", "python", "sql", "analytics", "data-pipelines", "ai"],
    content:
      "At Cognizant, engineered Python and SQL data pipelines powering enterprise e-commerce analytics dashboards, delivering 100+ structured data parameters to the AI and Analytics team.",
  },
  {
    id: "linkedin-internshala-machine-learning",
    title: "LinkedIn Internshala - Machine Learning Internship",
    source: "Profile.pdf",
    tags: ["linkedin", "internship", "machine-learning", "data-science", "classification", "regression"],
    content:
      "Completed a Machine Learning internship with Internshala from May 2020 to June 2020. The training covered introduction to machine learning, machine learning lifecycle stages, data exploration and manipulation, model building, evaluation metrics, and classification and regression models.",
  },
  {
    id: "linkedin-certification-machine-learning",
    title: "LinkedIn Certification - Machine Learning and Data Science",
    source: "Profile.pdf",
    tags: ["linkedin", "certification", "machine-learning", "data-science"],
    content:
      "Certification listed on the LinkedIn profile: Complete Machine Learning and Data Science: Zero to Mastery.",
  },
  {
    id: "linkedin-education-jiit",
    title: "LinkedIn Education - Jaypee Institute of Information Technology",
    source: "Profile.pdf",
    tags: ["linkedin", "education", "electronics", "communication-engineering"],
    content:
      "Bachelor of Technology in Electronics and Communications Engineering from Jaypee Institute of Information Technology, attended from July 2017 to May 2021.",
  },
];

export const resumeTextForMatching = resumeChunks
  .map((chunk) => `${chunk.title}:\n${chunk.content}\nSemantic tags - ${chunk.tags.join(", ")}`)
  .join("\n\n");
