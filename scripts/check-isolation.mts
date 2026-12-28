// Signs in as each school's bursar with the publishable key (what a browser
// has) and tries to reach the other school's data. Exits 1 if any attempt
// gets through.
//
//   npm run check:isolation

import { createClient } from "@supabase/supabase-js";
import { DEMO_PASSWORD, DEMO_SCHOOLS, otherSchool } from "../src/lib/demo.ts";
import { runIsolationChecks } from "../src/lib/isolation-checks.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error(
    "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local",
  );
  process.exit(1);
}

const fresh = () => createClient(url, key, { auth: { persistSession: false } });

let failures = 0;

for (const school of DEMO_SCHOOLS) {
  const db = fresh();
  const { error } = await db.auth.signInWithPassword({
    email: school.bursar.email,
    password: DEMO_PASSWORD,
  });
  if (error) {
    console.error(`Could not sign in as ${school.bursar.email}: ${error.message}`);
    process.exit(1);
  }

  const other = otherSchool(school.id);
  const results = await runIsolationChecks(db, fresh(), {
    mySchoolId: school.id,
    otherSchoolId: other.id,
    myStudentId: school.students[0].id,
    otherStudentId: other.students[0].id,
  });

  console.log(`\nSigned in as School ${school.letter} (${school.name})`);
  for (const r of results) {
    if (!r.passed) failures++;
    console.log(`  ${r.passed ? "PASS" : "FAIL"}  ${r.title}`);
    console.log(`        expected: ${r.expected}`);
    console.log(`        got:      ${r.got}`);
  }
  // local: end only this script's session, not visitors' demo sessions.
  await db.auth.signOut({ scope: "local" });
}

console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
