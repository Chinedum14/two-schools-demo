import { Suspense } from "react";
import { IsolationRunner } from "@/components/isolation-runner";
import { SchoolHeader } from "@/components/school-header";
import { otherSchool, schoolById } from "@/lib/demo";
import { requireBursar } from "@/lib/session";

export default function IsolationPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-500">Loading…</p>}>
      <Isolation />
    </Suspense>
  );
}

async function Isolation() {
  const { supabase, userId, schoolId } = await requireBursar();
  const me = schoolById(schoolId);
  if (!me) return <p className="p-8">This page only knows the two demo schools.</p>;
  const other = otherSchool(schoolId);

  const { data: member } = await supabase
    .from("school_members")
    .select("full_name")
    .eq("user_id", userId)
    .maybeSingle();

  return (
    <>
      <SchoolHeader
        letter={me.letter}
        schoolName={me.name}
        bursarName={member?.full_name ?? "bursar"}
        active="isolation"
      />
      <main className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-bold tracking-tight">Can School {me.letter} reach School {other.letter}?</h1>
        <p className="mt-2 max-w-3xl text-zinc-600">
          These checks run <strong>in your browser</strong>, with the same Supabase client and
          the same login the app uses: the publishable key plus your School {me.letter} session.
          No server code sits in between, so this is exactly what someone could try from the
          browser console. Every attempt should come back blocked by the database.
        </p>

        <div className="mt-6">
          <IsolationRunner
            mySchoolId={me.id}
            otherSchoolId={other.id}
            myStudentId={me.students[0].id}
            otherStudentId={other.students[0].id}
            otherLabel={`School ${other.letter}`}
          />
        </div>

        <section className="mt-10 rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">Why they fail</h2>
          <p className="mt-2 text-sm text-zinc-700">
            Row Level Security is on for every table. Each policy compares the row&apos;s{" "}
            <code className="font-mono">school_id</code> with the school in your login token.
            That value lives in <code className="font-mono">app_metadata</code>, which only the
            server can write, so a user can&apos;t change their own school.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs leading-relaxed text-zinc-100">
            {`create function current_school_id() returns uuid
language sql stable as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'school_id', '')::uuid
$$;

alter table students enable row level security;

create policy "see own school's students" on students
  for select to authenticated
  using (school_id = (select current_school_id()));

-- using: which rows you may touch. with check: what a row may become.
create policy "edit own school's students" on students
  for update to authenticated
  using (school_id = (select current_school_id()))
  with check (school_id = (select current_school_id()));`}
          </pre>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-700">
            <li>
              Invoices have no update policy at all. Only the server marks a fee paid, after
              Paystack confirms the money.
            </li>
            <li>
              Composite foreign keys stop an invoice pointing at another school&apos;s student,
              even from server code that uses the secret key.
            </li>
            <li>
              The totals view is created <code className="font-mono">with (security_invoker = true)</code>.
              Without it a view runs as its owner and skips Row Level Security.
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
