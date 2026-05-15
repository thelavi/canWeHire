import Link from "next/link";
import type { Application } from "@/lib/applications-store";
import { DemoTrackerClient } from "./demo-tracker-client";

export const dynamic = "force-static";

const NOW = "2026-05-15T10:00:00Z";

const SAMPLE_APPLICATIONS: Application[] = [
  {
    id: "demo-1",
    user_id: "demo",
    company: "Stripe",
    role: "Senior Frontend Engineer",
    status: "interview",
    source: "referral_employee",
    referrer_name: "Aditi (ex-colleague)",
    referrer_contact: "aditi@stripe.example",
    applied_at: "2026-04-22",
    last_update: "2026-05-08T14:30:00Z",
    notes: "Onsite scheduled 5/20. Loop: sys design, FE deep-dive, behavioral.",
    job_link: "https://stripe.com/jobs/senior-frontend",
    source_email_id: null,
    source_thread_id: null,
    timeline: [
      { at: "2026-04-22T09:00:00Z", status: "applied", note: "Aditi forwarded JD" },
      { at: "2026-04-29T17:00:00Z", status: "screening", note: "30 min recruiter call" },
      { at: "2026-05-08T14:30:00Z", status: "interview", note: "Tech screen passed" },
    ],
    created_at: "2026-04-22T09:00:00Z",
  },
  {
    id: "demo-2",
    user_id: "demo",
    company: "Linear",
    role: "Staff Engineer, Frontend",
    status: "screening",
    source: "referral_hr",
    referrer_name: "Marc (recruiter)",
    referrer_contact: "marc@linear.example",
    applied_at: "2026-05-02",
    last_update: "2026-05-10T11:00:00Z",
    notes: "Recruiter reached out via LinkedIn. Round 1 next week.",
    job_link: null,
    source_email_id: "abc123",
    source_thread_id: null,
    timeline: [
      { at: "2026-05-02T08:00:00Z", status: "applied", note: "Marc DM on LinkedIn" },
      { at: "2026-05-10T11:00:00Z", status: "screening", note: "Recruiter call scheduled" },
    ],
    created_at: "2026-05-02T08:00:00Z",
  },
  {
    id: "demo-3",
    user_id: "demo",
    company: "Vercel",
    role: "Frontend Engineer",
    status: "applied",
    source: "applied_directly",
    referrer_name: null,
    referrer_contact: null,
    applied_at: "2026-05-12",
    last_update: "2026-05-12T16:00:00Z",
    notes: "Applied via careers page. No referral.",
    job_link: "https://vercel.com/careers/frontend-engineer",
    source_email_id: null,
    source_thread_id: null,
    timeline: [{ at: "2026-05-12T16:00:00Z", status: "applied", note: "Cold apply" }],
    created_at: "2026-05-12T16:00:00Z",
  },
  {
    id: "demo-4",
    user_id: "demo",
    company: "Figma",
    role: "Senior Product Engineer",
    status: "offer",
    source: "referral_employee",
    referrer_name: "Karan",
    referrer_contact: "linkedin.com/in/karan",
    applied_at: "2026-03-15",
    last_update: "2026-05-13T18:00:00Z",
    notes: "Verbal offer received. Awaiting written. Comp under review.",
    job_link: null,
    source_email_id: null,
    source_thread_id: null,
    timeline: [
      { at: "2026-03-15T10:00:00Z", status: "applied" },
      { at: "2026-03-22T10:00:00Z", status: "screening" },
      { at: "2026-04-05T10:00:00Z", status: "interview" },
      { at: "2026-05-13T18:00:00Z", status: "offer", note: "Verbal offer" },
    ],
    created_at: "2026-03-15T10:00:00Z",
  },
  {
    id: "demo-5",
    user_id: "demo",
    company: "Notion",
    role: "Frontend Engineer",
    status: "rejected",
    source: "applied_directly",
    referrer_name: null,
    referrer_contact: null,
    applied_at: "2026-04-01",
    last_update: "2026-04-28T09:00:00Z",
    notes: "Rejected after final round. Feedback: 'team direction shift'.",
    job_link: "https://notion.so/careers",
    source_email_id: "def456",
    source_thread_id: null,
    timeline: [
      { at: "2026-04-01T10:00:00Z", status: "applied" },
      { at: "2026-04-12T10:00:00Z", status: "interview" },
      { at: "2026-04-28T09:00:00Z", status: "rejected", note: "Final round rejection" },
    ],
    created_at: "2026-04-01T10:00:00Z",
  },
  {
    id: "demo-6",
    user_id: "demo",
    company: "Datadog",
    role: "Senior Frontend Engineer",
    status: "ghosted",
    source: "applied_directly",
    referrer_name: null,
    referrer_contact: null,
    applied_at: "2026-03-01",
    last_update: "2026-03-01T10:00:00Z",
    notes: "No response in 60+ days. Auto-classified as ghosted.",
    job_link: null,
    source_email_id: null,
    source_thread_id: null,
    timeline: [{ at: "2026-03-01T10:00:00Z", status: "applied" }],
    created_at: "2026-03-01T10:00:00Z",
  },
  {
    id: "demo-7",
    user_id: "demo",
    company: "Anthropic",
    role: "Frontend Engineer, Claude",
    status: "screening",
    source: "applied_directly",
    referrer_name: null,
    referrer_contact: null,
    applied_at: "2026-05-08",
    last_update: "2026-05-14T13:00:00Z",
    notes: "Take-home assignment delivered. Awaiting feedback.",
    job_link: "https://anthropic.com/jobs",
    source_email_id: "ghi789",
    source_thread_id: null,
    timeline: [
      { at: "2026-05-08T10:00:00Z", status: "applied" },
      { at: "2026-05-14T13:00:00Z", status: "screening", note: "Take-home submitted" },
    ],
    created_at: "2026-05-08T10:00:00Z",
  },
];

void NOW;

export default function DemoTrackerPage() {
  return (
    <div className="min-h-screen bg-[#f7f8fb] text-[#18202f]">
      <header className="border-b border-[#dfe4ec] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#64748b]">
              CanWeHire · Demo
            </p>
            <h1 className="text-lg font-semibold text-[#111827]">Application tracker preview</h1>
          </div>
          <Link
            href="/"
            className="rounded-md border border-[#d8dee8] bg-white px-3 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#f1f5f9]"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:px-8">
        <section className="rounded-md border border-[#bae6fd] bg-[#f0f9ff] p-4">
          <h2 className="text-sm font-semibold text-[#0c4a6e]">Demo mode</h2>
          <p className="mt-1 text-xs text-[#0369a1]">
            This is an interactive preview with sample applications. You can drag cards
            between columns, add new entries, or edit existing ones — nothing is saved.
            Refresh to reset.
          </p>
        </section>

        <DemoTrackerClient initialApplications={SAMPLE_APPLICATIONS} />
      </main>
    </div>
  );
}
