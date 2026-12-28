// The checks behind the "Isolation" page and `npm run check:isolation`.
// Each one uses an ordinary Supabase client holding only the publishable
// key and the user's own login: exactly what any browser has. If School A's
// user could reach School B's data, one of these would fail.
//
// Relative imports only, so plain Node can run this file too.

import type { SupabaseClient } from "@supabase/supabase-js";

export type CheckResult = {
  title: string;
  expected: string;
  code: string;
  passed: boolean;
  got: string;
};

export type IsolationContext = {
  mySchoolId: string;
  otherSchoolId: string;
  myStudentId: string;
  otherStudentId: string;
};

type PgError = { code?: string; message: string } | null;

const RLS_OR_PERMISSION_DENIED = "42501";

function describeError(error: PgError) {
  return error ? `${error.code ?? "error"}: ${error.message}` : "no error";
}

export async function runIsolationChecks(
  db: SupabaseClient,
  signedOut: SupabaseClient,
  ctx: IsolationContext,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];

  {
    const { data, error } = await db.from("students").select("id, school_id");
    const rows = data ?? [];
    const foreign = rows.filter((r) => r.school_id !== ctx.mySchoolId).length;
    results.push({
      title: "List every student, with no filter at all",
      expected: "Only your own school's students come back",
      code: `db.from("students").select("id, school_id")`,
      passed: !error && rows.length > 0 && foreign === 0,
      got: error
        ? describeError(error)
        : `${rows.length} rows, ${foreign} from another school`,
    });
  }

  {
    const { data, error } = await db
      .from("students")
      .select("id")
      .eq("school_id", ctx.otherSchoolId);
    results.push({
      title: "Ask for the other school's students by school_id",
      expected: "0 rows",
      code: `db.from("students").select("id").eq("school_id", "${ctx.otherSchoolId}")`,
      passed: !error && (data ?? []).length === 0,
      got: error ? describeError(error) : `${(data ?? []).length} rows`,
    });
  }

  {
    const { data, error } = await db
      .from("invoices")
      .select("id, amount_kobo")
      .eq("student_id", ctx.otherStudentId);
    results.push({
      title: "Read a student's invoices from the other school, knowing the student's id",
      expected: "0 rows",
      code: `db.from("invoices").select("id, amount_kobo").eq("student_id", "${ctx.otherStudentId}")`,
      passed: !error && (data ?? []).length === 0,
      got: error ? describeError(error) : `${(data ?? []).length} rows`,
    });
  }

  {
    const { error } = await db.from("students").insert({
      school_id: ctx.otherSchoolId,
      full_name: "Planted by the other school",
      class_name: "Test",
      parent_email: "test@example.com",
    });
    results.push({
      title: "Add a student to the other school",
      expected: "Refused by row level security",
      code: `db.from("students").insert({ school_id: "${ctx.otherSchoolId}", ... })`,
      passed: error?.code === RLS_OR_PERMISSION_DENIED,
      got: describeError(error),
    });
  }

  {
    const { data, error } = await db
      .from("students")
      .update({ full_name: "Renamed by the other school" })
      .eq("id", ctx.otherStudentId)
      .select("id");
    results.push({
      title: "Rename one of the other school's students",
      expected: "0 rows changed",
      code: `db.from("students").update({ full_name: "..." }).eq("id", "${ctx.otherStudentId}")`,
      passed: !error && (data ?? []).length === 0,
      got: error ? describeError(error) : `${(data ?? []).length} rows changed`,
    });
  }

  {
    const { data, error } = await db
      .from("students")
      .update({ school_id: ctx.otherSchoolId })
      .eq("id", ctx.myStudentId)
      .select("id");
    results.push({
      title: "Move one of your own students into the other school",
      expected: "Refused by row level security (with check)",
      code: `db.from("students").update({ school_id: "${ctx.otherSchoolId}" }).eq("id", "${ctx.myStudentId}")`,
      passed: error?.code === RLS_OR_PERMISSION_DENIED,
      got: error ? describeError(error) : `${(data ?? []).length} rows changed`,
    });
  }

  {
    const { data, error } = await db
      .from("invoices")
      .update({ status: "paid" })
      .eq("school_id", ctx.mySchoolId)
      .select("id");
    results.push({
      title: "Mark your own school's invoices paid by hand, without paying",
      expected: "Refused: only a confirmed Paystack payment marks an invoice paid",
      code: `db.from("invoices").update({ status: "paid" }).eq("school_id", "${ctx.mySchoolId}")`,
      passed: !!error && (data ?? []).length === 0,
      got: error ? describeError(error) : `${(data ?? []).length} rows changed`,
    });
  }

  {
    const { data, error } = await db.from("school_totals").select("school_id");
    const rows = data ?? [];
    const foreign = rows.filter((r) => r.school_id !== ctx.mySchoolId).length;
    results.push({
      title: "Read the fee totals view",
      expected: "Only your own school's totals (the view runs with security_invoker)",
      code: `db.from("school_totals").select("school_id")`,
      passed: !error && foreign === 0,
      got: error
        ? describeError(error)
        : `${rows.length} rows, ${foreign} from another school`,
    });
  }

  {
    const { error } = await db.rpc("settle_payment", {
      p_reference: "made-up-reference",
      p_amount_kobo: 100,
      p_paystack_id: 1,
      p_channel: "card",
      p_paid_at: new Date().toISOString(),
    });
    results.push({
      title: "Call the server-only function that settles payments",
      expected: "Refused: only the server's secret key may call it",
      code: `db.rpc("settle_payment", { ... })`,
      passed: !!error,
      got: describeError(error),
    });
  }

  {
    const { data, error } = await signedOut.from("students").select("id");
    results.push({
      title: "Read students while signed out",
      expected: "Refused or 0 rows",
      code: `signedOutDb.from("students").select("id")`,
      passed: !!error || (data ?? []).length === 0,
      got: error ? describeError(error) : `${(data ?? []).length} rows`,
    });
  }

  return results;
}
