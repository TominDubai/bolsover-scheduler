import Link from "next/link";
import Shell from "@/components/Shell";
import Failed from "@/components/Failed";
import JobsList from "@/components/JobsList";
import { getJobs, getMe, getPeople } from "@/lib/data";
import { JOB_HORIZON_DAYS, jobsDueNow, title, type Job } from "@/lib/model";

export const dynamic = "force-dynamic";

type SP = { view?: string; who?: string };

/** Management's page: who is behind, on what. One row per person, then every late job under it. */
function Team({ jobs }: { jobs: Job[] }) {
  const open = jobsDueNow(jobs);
  const late = open.filter((j) => j.overdue);
  const byOwner = new Map<string, { id: string | null; name: string; late: Job[]; soon: Job[] }>();
  for (const j of open) {
    const key = j.owner_id ?? "none";
    if (!byOwner.has(key)) byOwner.set(key, { id: j.owner_id, name: j.owner ? title(j.owner) : "No PM named", late: [], soon: [] });
    (j.overdue ? byOwner.get(key)!.late : byOwner.get(key)!.soon).push(j);
  }
  const people = [...byOwner.values()].sort((a, b) => b.late.length - a.late.length || a.name.localeCompare(b.name));
  const noProgramme = jobs.filter((j) => j.kind === "programme");
  return (
    <>
      <section className="summary">
        <div className="stats">
          <div className={`stat${late.length ? " crit" : ""}`}><b>{late.length}</b><span>jobs late</span></div>
          <div className="stat"><b>{open.length - late.length}</b><span>due in the next {JOB_HORIZON_DAYS} days</span></div>
          <div className={`stat${noProgramme.length ? " warn" : ""}`}><b>{noProgramme.length}</b><span>live projects with no programme</span></div>
          <div className="stat"><b>{jobs.filter((j) => j.kind === "checkin" && !j.done_on).length}</b><span>check-ins still to come this week</span></div>
        </div>
      </section>
      <main className="jobsmain">
        {people.length === 0 ? <p className="empty-items">Nothing is late and nothing is due. Either everything is ticked, or no programme is loaded yet.</p> : (
          <div className="jobs">
            {people.map((p) => (
              <section key={p.id ?? "none"} className="jobperson">
                <h3>{p.id ? <Link href={`/jobs?who=${p.id}`}>{p.name}</Link> : p.name}<span className={`pill ${p.late.length ? "crit" : "ok"}`}>{p.late.length ? `${p.late.length} late` : "Nothing late"}</span><span className="pill">{p.soon.length} coming up</span></h3>
                {p.late.length > 0 && <JobsList jobs={p.late} canAct={false} />}
              </section>
            ))}
          </div>
        )}
      </main>
    </>
  );
}

/** A PM's own page: everything he owes across his projects, late first, each with a tick. */
function Mine({ jobs, name, own }: { jobs: Job[]; name: string; own: boolean }) {
  const open = jobsDueNow(jobs);
  const late = open.filter((j) => j.overdue).length;
  const later = jobs.filter((j) => !j.done_on).length - open.length;
  const today = new Date(); today.setDate(today.getDate() - 7);
  const since = today.toISOString().slice(0, 10);
  const done = jobs.filter((j) => j.done_on && j.done_on >= since).length;
  return (
    <>
      <section className="summary">
        <div className="stats">
          <div className={`stat${late ? " crit" : ""}`}><b>{late}</b><span>late</span></div>
          <div className="stat"><b>{open.length - late}</b><span>due in the next {JOB_HORIZON_DAYS} days</span></div>
          <div className="stat"><b>{done}</b><span>ticked in the last 7 days</span></div>
        </div>
        {!own && <p className="note teamnote">You are looking at <b>{name}</b>&rsquo;s list. <Link href="/jobs?view=team"><u>Back to everyone</u></Link></p>}
      </section>
      <main className="jobsmain">
        {open.length === 0
          ? <p className="empty-items">{own ? "Nothing is due from you in the next two weeks." : "Nothing is due in the next two weeks."}{later > 0 ? ` ${later} job${later === 1 ? "" : "s"} further out.` : ""}</p>
          : <JobsList jobs={open} canAct={own} />}
      </main>
    </>
  );
}

async function Inner({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const me = await getMe();
  const manager = me.isAdmin || me.canProjects || me.canTeam;
  const who = manager && sp.who ? sp.who : me.id;
  const [all, people] = await Promise.all([getJobs(manager ? null : who), manager ? getPeople() : Promise.resolve([])]);
  const own = all.filter((j) => j.owner_id === who);
  // a manager who runs no jobs himself lands on everyone's list; "Mine" is still one tap away
  const team = manager && (sp.view === "team" || (!sp.view && !sp.who && own.length === 0));
  const jobs = team ? all : own;
  const name = who === me.id ? me.name : (people.find((p) => p.id === who)?.name ?? "someone");
  const tools = manager ? (
    <div className="seg">
      <Link href="/jobs?view=mine" className={"btn sm " + (!team && who === me.id ? "" : "ghost")}>Mine</Link>
      <Link href="/jobs?view=team" className={"btn sm " + (team ? "" : "ghost")}>Everyone</Link>
    </div>
  ) : undefined;
  return <Shell active="jobs" tools={tools}>{team ? <Team jobs={jobs} /> : <Mine jobs={jobs} name={title(name)} own={who === me.id} />}</Shell>;
}

export default async function JobsPage(props: Parameters<typeof Inner>[0]) {
  try { return await Inner(props); }
  catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_")) throw e;
    return <Shell><Failed what="the jobs list" error={e} /></Shell>;
  }
}
