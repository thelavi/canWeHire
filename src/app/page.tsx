import { loadResumeKnowledge, resumeSummary } from "@/lib/resume-knowledge";
import { RecruiterDashboard } from "./components/recruiter-dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const profile = await loadResumeKnowledge()
    .then(({ sections, stored }) => ({ ...resumeSummary(sections), stored }))
    .catch(() => null);
  return <RecruiterDashboard profile={profile} />;
}
