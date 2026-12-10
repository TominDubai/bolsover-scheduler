"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { jobDue, title, todayDubai, type CheckinStatus, type Job } from "@/lib/model";
import { setMilestone, addCheckin } from "@/app/actions";

const nice = (s: string | null) => (s ? title(s).replace(/\bMep\b/, "MEP").replace(/\bHvac\b/, "HVAC") : "");

/** One job: what it is, when it is due, and the one tap that closes it. */
function JobRow({ j, showOwner, canAct }: { j: Job; showOwner: boolean; canAct: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<CheckinStatus | null>(null);   // Slipping / Blocked need a line of explanation
  const [note, setNote] = useState("");
  const due = jobDue(j);
  const href = `/projects/${j.project_id}` + (j.package_id ? `?pkg=${j.package_id}#packages` : j.kind === "checkin" ? "#checkin" : "#packages");

  const tick = () => start(async () => {
    setErr(null);
    const r = await setMilestone(j.project_id, j.package_id!, j.milestone!, todayDubai());
    if (r?.error) setErr(r.error.includes("row-level security") ? "Only the PM or site engineer on this job can tick this." : r.error); else router.refresh();
  });
  const checkin = (status: CheckinStatus, text: string) => start(async () => {
    setErr(null);
    const fd = new FormData(); fd.set("status", status); fd.set("note", text);
    const r = await addCheckin(j.project_id, null, fd);
    if (r?.error) setErr(r.error); else { setAsk(null); setNote(""); router.refresh(); }
  });

  return (
    <li className={`job ${due.tone}`}>
      <div className="job-what">
        <b>{j.label}</b>
        {j.package_name && <Link href={href} className="job-pkg">{nice(j.package_name)}{j.supplier ? ` · ${j.supplier}` : ""}</Link>}
        {showOwner && <small>{j.owner ? title(j.owner) : "No PM named"}</small>}
        {err && <span className="msg err">{err}</span>}
        {ask && (
          <span className="job-note">
            <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder={ask === "SLIPPING" ? "What is slipping?" : "What is blocking you?"} />
            <button type="button" className="btn sm" disabled={pending || !note.trim()} onClick={() => checkin(ask, note.trim())}>Send</button>
            <button type="button" className="btn ghost sm" onClick={() => setAsk(null)}>Cancel</button>
          </span>
        )}
      </div>
      <span className={`pill ${due.tone}`}>{due.text}</span>
      <div className="job-do">
        {!canAct ? <Link href={href} className="btn ghost sm">Open</Link>
          : j.milestone ? <button type="button" className="btn sm" disabled={pending} onClick={tick}>{pending ? "Saving…" : "Done"}</button>
          : j.kind === "checkin" ? (!ask && <>
              <button type="button" className="btn sm ok" disabled={pending} onClick={() => checkin("ON_TRACK", "")}>On track</button>
              <button type="button" className="btn sm warn" disabled={pending} onClick={() => setAsk("SLIPPING")}>Slipping</button>
              <button type="button" className="btn sm crit" disabled={pending} onClick={() => setAsk("BLOCKED")}>Blocked</button>
            </>)
          : <Link href={href} className="btn ghost sm">{j.kind === "programme" ? "Add packages" : "Set dates"}</Link>}
      </div>
    </li>
  );
}

/** Jobs grouped by project, worst first. `canAct` is false when a manager is looking at someone else's list. */
export default function JobsList({ jobs, showOwner = false, canAct = true }: { jobs: Job[]; showOwner?: boolean; canAct?: boolean }) {
  const groups: { id: string; name: string; enq: string | null; rows: Job[] }[] = [];
  for (const j of jobs) {
    let g = groups.find((x) => x.id === j.project_id);
    if (!g) { g = { id: j.project_id, name: j.project_name, enq: j.enquiry_no, rows: [] }; groups.push(g); }
    g.rows.push(j);
  }
  return (
    <div className="jobs">
      {groups.map((g) => (
        <section key={g.id} className="panel jobgroup">
          <h2><Link href={`/projects/${g.id}`}>{title(g.name)}</Link><small>{g.enq ?? ""}</small><span className="count">{g.rows.filter((r) => r.overdue).length > 0 ? `${g.rows.filter((r) => r.overdue).length} late` : `${g.rows.length} open`}</span></h2>
          <ul>{g.rows.map((j) => <JobRow key={j.id} j={j} showOwner={showOwner} canAct={canAct} />)}</ul>
        </section>
      ))}
    </div>
  );
}
