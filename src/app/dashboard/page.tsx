import { Suspense } from "react";
import { addFee, payInvoice } from "@/app/actions";
import { SchoolHeader } from "@/components/school-header";
import { SubmitButton } from "@/components/submit-button";
import { FEE_CHOICES, naira, schoolById } from "@/lib/demo";
import { requireBursar } from "@/lib/session";
import { SCHOOL_THEME } from "@/lib/theme";

type Invoice = {
  id: string;
  description: string;
  amount_kobo: number;
  status: "unpaid" | "paid";
  paid_at: string | null;
};

type Student = {
  id: string;
  full_name: string;
  class_name: string;
  parent_email: string;
  invoices: Invoice[];
};

type Payment = {
  reference: string;
  amount_kobo: number;
  status: "pending" | "success" | "failed";
  channel: string | null;
  note: string | null;
  created_at: string;
  invoices: { description: string; students: { full_name: string } | null } | null;
};

const PAY_MESSAGES: Record<string, string> = {
  cancelled: "Payment cancelled. Nothing was charged.",
  error: "Paystack could not start the payment. Try again in a moment.",
  "not-found": "That fee isn't one of your school's.",
  "already-paid": "That fee is already paid.",
  "not-configured": "Paystack isn't connected on this site yet, so payments are switched off.",
};

const when = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-500">Loading your school…</p>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard">["searchParams"];
}) {
  const { supabase, userId, schoolId } = await requireBursar();
  const { pay } = await searchParams;

  // No .eq("school_id", ...) anywhere below: Row Level Security already
  // limits every query to the user's own school.
  const [schoolRes, memberRes, totalsRes, studentsRes, paymentsRes] = await Promise.all([
    supabase.from("schools").select("name").single(),
    supabase.from("school_members").select("full_name").eq("user_id", userId).maybeSingle(),
    supabase.from("school_totals").select("*").maybeSingle(),
    supabase
      .from("students")
      .select("id, full_name, class_name, parent_email, invoices(id, description, amount_kobo, status, paid_at)")
      .order("class_name")
      .order("created_at", { referencedTable: "invoices" }),
    supabase
      .from("payments")
      .select("reference, amount_kobo, status, channel, note, created_at, invoices(description, students(full_name))")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const letter = schoolById(schoolId)?.letter ?? "A";
  const theme = SCHOOL_THEME[letter];
  const students = (studentsRes.data ?? []) as Student[];
  const payments = (paymentsRes.data ?? []) as unknown as Payment[];
  const totals = totalsRes.data ?? {
    outstanding_kobo: 0,
    unpaid_count: 0,
    collected_kobo: 0,
    paid_count: 0,
  };
  const notice = typeof pay === "string" ? PAY_MESSAGES[pay] : undefined;

  return (
    <>
      <SchoolHeader
        letter={letter}
        schoolName={schoolRes.data?.name ?? "Your school"}
        bursarName={memberRes.data?.full_name ?? "bursar"}
        active="fees"
      />
      <main className="mx-auto w-full max-w-5xl px-4 py-8">
        {notice && (
          <p className="mb-6 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700">
            {notice}
          </p>
        )}

        <section className="grid gap-4 sm:grid-cols-3">
          <Stat label="Outstanding" value={naira(totals.outstanding_kobo)} sub={`${totals.unpaid_count} unpaid fees`} />
          <Stat label="Collected" value={naira(totals.collected_kobo)} sub={`${totals.paid_count} paid through Paystack`} />
          <Stat label="Students" value={String(students.length)} sub="in your school only" />
        </section>

        <aside className={`mt-6 rounded-lg border px-4 py-3 text-sm ${theme.soft}`}>
          <strong className={theme.text}>Paystack test mode.</strong>{" "}
          <span className="text-zinc-700">
            Pay with the test card <span className="font-mono">4084 0840 8408 4081</span>, CVV{" "}
            <span className="font-mono">408</span>, any future expiry date. No real money moves.
          </span>
        </aside>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Students and fees</h2>
          <ul className="mt-3 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
            {students.map((student) => (
              <li key={student.id} className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium text-zinc-900">{student.full_name}</p>
                    <p className="text-xs text-zinc-500">
                      {student.class_name} · parent {student.parent_email}
                    </p>
                  </div>
                  <form action={addFee} className="flex items-center gap-2">
                    <input type="hidden" name="studentId" value={student.id} />
                    <select
                      name="fee"
                      aria-label={`Fee to add for ${student.full_name}`}
                      className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm"
                    >
                      {FEE_CHOICES.map((fee) => (
                        <option key={fee.key} value={fee.key}>
                          {fee.description}, {naira(fee.amountKobo)}
                        </option>
                      ))}
                    </select>
                    <SubmitButton className="bg-zinc-700 hover:bg-zinc-900" pendingText="Adding…">
                      Add fee
                    </SubmitButton>
                  </form>
                </div>
                <ul className="mt-3 space-y-2">
                  {student.invoices.map((invoice) => (
                    <li
                      key={invoice.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-2"
                    >
                      <span className="text-sm text-zinc-800">{invoice.description}</span>
                      <span className="flex items-center gap-3">
                        <span className="font-mono text-sm">{naira(invoice.amount_kobo)}</span>
                        {invoice.status === "paid" ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                            Paid
                          </span>
                        ) : (
                          <form action={payInvoice}>
                            <input type="hidden" name="invoiceId" value={invoice.id} />
                            <SubmitButton className={theme.button} pendingText="Opening Paystack…">
                              Pay with Paystack
                            </SubmitButton>
                          </form>
                        )}
                      </span>
                    </li>
                  ))}
                  {student.invoices.length === 0 && (
                    <li className="text-sm text-zinc-500">No fees yet.</li>
                  )}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Recent payments</h2>
          {payments.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">No payments yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">When</th>
                    <th className="px-4 py-2 font-medium">For</th>
                    <th className="px-4 py-2 font-medium">Amount</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Paystack reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {payments.map((p) => (
                    <tr key={p.reference}>
                      <td className="whitespace-nowrap px-4 py-2 text-zinc-600">
                        {when.format(new Date(p.created_at))}
                      </td>
                      <td className="px-4 py-2">
                        {p.invoices?.students?.full_name}, {p.invoices?.description}
                      </td>
                      <td className="px-4 py-2 font-mono">{naira(p.amount_kobo)}</td>
                      <td className="px-4 py-2">
                        <PaymentStatus status={p.status} channel={p.channel} note={p.note} />
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-zinc-500">{p.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-zinc-900">{value}</p>
      <p className="text-xs text-zinc-500">{sub}</p>
    </div>
  );
}

function PaymentStatus({
  status,
  channel,
  note,
}: {
  status: Payment["status"];
  channel: string | null;
  note: string | null;
}) {
  const styles = {
    success: "bg-emerald-100 text-emerald-800",
    pending: "bg-zinc-100 text-zinc-700",
    failed: "bg-red-100 text-red-800",
  } as const;
  const label = {
    success: channel ? `Paid by ${channel}` : "Paid",
    pending: "Not completed",
    failed: "Failed",
  }[status];
  return (
    <span title={note ?? undefined} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}>
      {label}
    </span>
  );
}
