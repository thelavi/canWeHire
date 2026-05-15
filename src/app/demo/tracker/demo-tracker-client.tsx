"use client";

import { useMemo, useState } from "react";
import type {
  Application,
  ApplicationSource,
  ApplicationStatus,
} from "@/lib/applications-store";
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
} from "@/lib/applications-store";

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  ghosted: "Ghosted",
};

const STATUS_COLORS: Record<ApplicationStatus, string> = {
  applied: "border-[#cbd5e1] bg-[#f8fafc]",
  screening: "border-[#bae6fd] bg-[#f0f9ff]",
  interview: "border-[#fde68a] bg-[#fffbeb]",
  offer: "border-[#86efac] bg-[#f0fdf4]",
  rejected: "border-[#fca5a5] bg-[#fef2f2]",
  ghosted: "border-[#d4d4d8] bg-[#fafafa]",
};

const SOURCE_BADGES: Record<ApplicationSource, { label: string; cls: string }> = {
  applied_directly: { label: "Direct", cls: "bg-[#e0e7ff] text-[#3730a3]" },
  referral_employee: { label: "Ref · Emp", cls: "bg-[#fef3c7] text-[#92400e]" },
  referral_hr: { label: "Ref · HR", cls: "bg-[#fce7f3] text-[#9d174d]" },
};

const SOURCE_LABELS: Record<ApplicationSource, string> = {
  applied_directly: "Applied directly",
  referral_employee: "Referral — employee",
  referral_hr: "Referral — HR / recruiter",
};

type DraftApplication = {
  id?: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  source: ApplicationSource;
  referrerName: string;
  referrerContact: string;
  appliedAt: string;
  notes: string;
  jobLink: string;
};

function emptyDraft(): DraftApplication {
  return {
    company: "",
    role: "",
    status: "applied",
    source: "applied_directly",
    referrerName: "",
    referrerContact: "",
    appliedAt: new Date().toISOString().slice(0, 10),
    notes: "",
    jobLink: "",
  };
}

function toDraft(app: Application): DraftApplication {
  return {
    id: app.id,
    company: app.company,
    role: app.role ?? "",
    status: app.status,
    source: app.source,
    referrerName: app.referrer_name ?? "",
    referrerContact: app.referrer_contact ?? "",
    appliedAt: app.applied_at.slice(0, 10),
    notes: app.notes ?? "",
    jobLink: app.job_link ?? "",
  };
}

function draftToApp(draft: DraftApplication, existing?: Application): Application {
  const now = new Date().toISOString();
  const id = existing?.id ?? `demo-${Math.random().toString(36).slice(2, 9)}`;
  const timeline = existing
    ? existing.status !== draft.status
      ? [...existing.timeline, { at: now, status: draft.status }]
      : existing.timeline
    : [{ at: now, status: draft.status, note: "Created" }];

  return {
    id,
    user_id: "demo",
    company: draft.company,
    role: draft.role || null,
    status: draft.status,
    source: draft.source,
    referrer_name: draft.referrerName || null,
    referrer_contact: draft.referrerContact || null,
    applied_at: draft.appliedAt,
    last_update: now,
    notes: draft.notes || null,
    job_link: draft.jobLink || null,
    source_email_id: existing?.source_email_id ?? null,
    source_thread_id: existing?.source_thread_id ?? null,
    timeline,
    created_at: existing?.created_at ?? now,
  };
}

export function DemoTrackerClient({
  initialApplications,
}: Readonly<{ initialApplications: Application[] }>) {
  const [apps, setApps] = useState<Application[]>(initialApplications);
  const [draft, setDraft] = useState<DraftApplication | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const out: Record<ApplicationStatus, Application[]> = {
      applied: [],
      screening: [],
      interview: [],
      offer: [],
      rejected: [],
      ghosted: [],
    };
    for (const app of apps) out[app.status].push(app);
    return out;
  }, [apps]);

  function openCreate() {
    setDraft(emptyDraft());
  }

  function openEdit(app: Application) {
    setDraft(toDraft(app));
  }

  function handleSubmit(formData: FormData) {
    if (!draft) return;
    const next: DraftApplication = {
      id: draft.id,
      company: String(formData.get("company") ?? "").trim(),
      role: String(formData.get("role") ?? ""),
      status: String(formData.get("status") ?? "applied") as ApplicationStatus,
      source: String(formData.get("source") ?? "applied_directly") as ApplicationSource,
      referrerName: String(formData.get("referrerName") ?? ""),
      referrerContact: String(formData.get("referrerContact") ?? ""),
      appliedAt: String(formData.get("appliedAt") ?? new Date().toISOString().slice(0, 10)),
      notes: String(formData.get("notes") ?? ""),
      jobLink: String(formData.get("jobLink") ?? ""),
    };
    if (!next.company) return;

    if (next.id) {
      const existing = apps.find((a) => a.id === next.id);
      const updated = draftToApp(next, existing);
      setApps((prev) => prev.map((a) => (a.id === next.id ? updated : a)));
    } else {
      const created = draftToApp(next);
      setApps((prev) => [created, ...prev]);
    }
    setDraft(null);
  }

  function handleDelete(id: string) {
    if (!confirm("Delete this application? (Demo only — refresh to restore.)")) return;
    setApps((prev) => prev.filter((a) => a.id !== id));
  }

  function handleDropOnColumn(status: ApplicationStatus) {
    if (!dragging) return;
    const id = dragging;
    setDragging(null);
    setApps((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              last_update: new Date().toISOString(),
              timeline: [...a.timeline, { at: new Date().toISOString(), status }],
            }
          : a,
      ),
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={openCreate}
          className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937]"
        >
          + Add application
        </button>
      </div>

      <div className="-mx-5 overflow-x-auto px-5 sm:-mx-8 sm:px-8">
        <div className="flex min-w-max gap-3 pb-2">
          {APPLICATION_STATUSES.map((status) => (
          <div
            key={status}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDropOnColumn(status)}
            className={`flex w-[260px] shrink-0 flex-col gap-2 self-start rounded-md border ${STATUS_COLORS[status]} p-2 min-h-[200px]`}
          >
            <header className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                {STATUS_LABELS[status]}
              </h2>
              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#64748b]">
                {grouped[status].length}
              </span>
            </header>
            <ul className="flex min-w-0 flex-col gap-2">
              {grouped[status].map((app) => {
                const badge = SOURCE_BADGES[app.source];
                return (
                  <li
                    key={app.id}
                    draggable
                    onDragStart={() => setDragging(app.id)}
                    onDragEnd={() => setDragging(null)}
                    className={`flex min-w-0 cursor-grab flex-col gap-1 overflow-hidden rounded-md border border-[#e2e8f0] bg-white p-2.5 text-xs shadow-sm transition hover:shadow ${
                      dragging === app.id ? "opacity-50" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#111827]">
                          {app.company}
                        </p>
                        {app.role ? (
                          <p className="truncate text-[11px] text-[#64748b]">{app.role}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {app.source_email_id ? (
                          <span
                            className="rounded bg-[#dcfce7] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#166534]"
                            title="Discovered via Gmail sync"
                          >
                            Gmail
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {app.referrer_name ? (
                      <p className="text-[11px] text-[#64748b]">
                        via <strong>{app.referrer_name}</strong>
                      </p>
                    ) : null}
                    {app.job_link ? (
                      <a
                        href={app.job_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate text-[11px] text-[#2563eb] hover:underline"
                      >
                        {app.job_link}
                      </a>
                    ) : null}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-[#94a3b8]">
                        {new Date(app.last_update).toLocaleDateString()}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(app)}
                          className="rounded border border-[#d8dee8] px-1.5 py-0.5 text-[10px] text-[#475569] hover:bg-[#f1f5f9]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(app.id)}
                          className="rounded border border-[#fca5a5] px-1.5 py-0.5 text-[10px] text-[#b91c1c] hover:bg-[#fef2f2]"
                        >
                          Del
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
              {grouped[status].length === 0 ? (
                <li className="px-1 py-2 text-[11px] italic text-[#94a3b8]">empty</li>
              ) : null}
            </ul>
          </div>
          ))}
        </div>
      </div>

      {draft ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDraft(null);
          }}
        >
          <form
            action={handleSubmit}
            className="grid w-full max-w-lg gap-3 rounded-md bg-white p-5 shadow-xl"
          >
            <h3 className="text-base font-semibold">
              {draft.id ? "Edit application" : "Add application"}
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span>Company *</span>
                <input
                  name="company"
                  defaultValue={draft.company}
                  required
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span>Role</span>
                <input
                  name="role"
                  defaultValue={draft.role}
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span>Status</span>
                <select
                  name="status"
                  defaultValue={draft.status}
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                >
                  {APPLICATION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                <span>Source</span>
                <select
                  name="source"
                  defaultValue={draft.source}
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                >
                  {APPLICATION_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {SOURCE_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                <span>Referrer name</span>
                <input
                  name="referrerName"
                  defaultValue={draft.referrerName}
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span>Referrer contact</span>
                <input
                  name="referrerContact"
                  defaultValue={draft.referrerContact}
                  placeholder="email or LinkedIn"
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span>Applied date</span>
                <input
                  type="date"
                  name="appliedAt"
                  defaultValue={draft.appliedAt}
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span>Job link</span>
                <input
                  name="jobLink"
                  type="url"
                  defaultValue={draft.jobLink}
                  placeholder="https://…"
                  className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
                />
              </label>
            </div>

            <label className="grid gap-1 text-sm">
              <span>Notes</span>
              <textarea
                name="notes"
                defaultValue={draft.notes}
                rows={3}
                className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-md border border-[#d8dee8] px-3 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937]"
              >
                {draft.id ? "Save" : "Create"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
