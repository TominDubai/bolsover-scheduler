import Link from "next/link";
import { signOut } from "@/app/actions";
import { getMe, getUser } from "@/lib/data";
import { title } from "@/lib/model";
import InstallApp from "@/components/InstallApp";

export function Monogram() {
  return <img className="mono" src="/bolsover-mark.svg" alt="Bolsover" width={34} height={34} />;
}

export default async function Shell({ active, children, tools }: { active?: "jobs" | "board" | "list" | "estimation" | "rates" | "report" | "team" | "meetings" | "packages" | "suppliers"; children: React.ReactNode; tools?: React.ReactNode }) {
  const [user, me] = await Promise.all([getUser(), getMe().catch(() => ({ id: null, name: "", role: "", canEstimation: false, canProjects: false, canTeam: false, isAdmin: false }))]);
  return (
    <>
      <header className="top">
        <Link href="/jobs" className="brand"><Monogram /><span className="wordmark">Bolsover</span><span className="sub">Projects 2026</span></Link>
        <nav className="tabs">
          <Link href="/jobs" className={"tab" + (active === "jobs" ? " on" : "")}>My jobs</Link>
          <Link href="/estimation" className={"tab" + (active === "estimation" ? " on" : "")}>Estimation</Link>
          <Link href="/rates" className={"tab" + (active === "rates" ? " on" : "")}>Rates</Link>
          <Link href="/board" className={"tab" + (active === "board" ? " on" : "")}>Board</Link>
          <Link href="/list" className={"tab" + (active === "list" ? " on" : "")}>List</Link>
          <Link href="/packages" className={"tab" + (active === "packages" ? " on" : "")}>Packages</Link>
          <Link href="/suppliers" className={"tab" + (active === "suppliers" ? " on" : "")}>Suppliers</Link>
          <Link href="/report" className={"tab" + (active === "report" ? " on" : "")}>Daily</Link>
          <Link href="/meetings" className={"tab" + (active === "meetings" ? " on" : "")}>Meetings</Link>
          <Link href="/team" className={"tab" + (active === "team" ? " on" : "")}>Team</Link>
        </nav>
        <div className="tools">
          {tools}
          <InstallApp />
          {me.canProjects && <Link href="/projects/new" className="btn sm bronze">+ Project</Link>}
          {user && <form action={signOut} className="userform"><span className="user">{title(me.name) || user.email}</span><button className="btn ghost sm" title={user.email ?? ""}>Sign out</button></form>}
        </div>
      </header>
      {children}
    </>
  );
}
