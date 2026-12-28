// Creates (or resets) the two demo schools, their bursar logins and their
// students and fees. Safe to run again: it puts the demo back to its start.
//
//   npm run seed
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
// The secret key skips RLS, which is why this runs on your machine and never
// in the browser.

import { createClient, type User } from "@supabase/supabase-js";
import { DEMO_PASSWORD, DEMO_SCHOOLS } from "../src/lib/demo.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret =
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !secret) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}

const admin = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function check<T>(label: string, result: { data: T; error: unknown }): T {
  if (result.error) {
    console.error(`${label} failed:`, result.error);
    process.exit(1);
  }
  return result.data;
}

async function findUser(email: string): Promise<User | null> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user) return user;
    if (data.users.length < 200) return null;
  }
}

for (const school of DEMO_SCHOOLS) {
  check(
    `school ${school.letter}`,
    await admin.from("schools").upsert({ id: school.id, name: school.name }),
  );

  // The school goes in app_metadata, which only the server can write.
  const appMetadata = { school_id: school.id, role: "bursar" };
  const existing = await findUser(school.bursar.email);
  const saved = existing
    ? await admin.auth.admin.updateUserById(existing.id, {
        password: DEMO_PASSWORD,
        app_metadata: appMetadata,
        email_confirm: true,
      })
    : await admin.auth.admin.createUser({
        email: school.bursar.email,
        password: DEMO_PASSWORD,
        app_metadata: appMetadata,
        email_confirm: true,
      });
  if (saved.error || !saved.data.user) {
    console.error(`saving ${school.bursar.email} failed:`, saved.error);
    process.exit(1);
  }
  const user = saved.data.user;

  check(
    `member ${school.bursar.email}`,
    await admin.from("school_members").upsert({
      user_id: user.id,
      school_id: school.id,
      full_name: school.bursar.fullName,
      role: "bursar",
    }),
  );

  // Start the school's data again. Deleting students also deletes their
  // invoices and payments (on delete cascade).
  check(
    `clear school ${school.letter}`,
    await admin.from("students").delete().eq("school_id", school.id),
  );

  check(
    `students ${school.letter}`,
    await admin.from("students").insert(
      school.students.map((s) => ({
        id: s.id,
        school_id: school.id,
        full_name: s.fullName,
        class_name: s.className,
        parent_email: s.parentEmail,
      })),
    ),
  );

  check(
    `invoices ${school.letter}`,
    await admin.from("invoices").insert(
      school.students.flatMap((s) =>
        s.fees.map((fee) => ({
          school_id: school.id,
          student_id: s.id,
          description: fee.description,
          amount_kobo: fee.amountKobo,
        })),
      ),
    ),
  );

  console.log(
    `School ${school.letter} (${school.name}): ${school.students.length} students, login ${school.bursar.email}`,
  );
}

console.log(`Demo password for both logins: ${DEMO_PASSWORD}`);
