import Link from "next/link";
import { Suspense } from "react";
import { naira } from "@/lib/demo";
import { confirmWithPaystack, type SettleOutcome } from "@/lib/settle";
import { createClient } from "@/lib/supabase/server";

// Paystack sends the parent back here with ?reference=... after checkout.
// The page doesn't trust that redirect: it asks Paystack for the result.
export default function PaymentCallbackPage({ searchParams }: PageProps<"/payments/callback">) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      <Suspense fallback={<p className="text-zinc-600">Checking the payment with Paystack…</p>}>
        <Result searchParams={searchParams} />
      </Suspense>
      <p className="mt-8">
        <Link href="/dashboard" className="text-sm font-medium text-zinc-900 underline">
          Back to fees
        </Link>
      </p>
    </main>
  );
}

const TITLES: Record<SettleOutcome, { title: string; tone: "good" | "bad" | "warn" }> = {
  settled: { title: "Payment confirmed", tone: "good" },
  already_settled: { title: "Payment confirmed", tone: "good" },
  duplicate_payment: { title: "This fee was already paid", tone: "warn" },
  amount_mismatch: { title: "Amount doesn't match the fee", tone: "bad" },
  unknown_reference: { title: "We have no record of this payment", tone: "bad" },
  not_paid: { title: "Payment not completed", tone: "bad" },
};

async function Result({
  searchParams,
}: {
  searchParams: PageProps<"/payments/callback">["searchParams"];
}) {
  const params = await searchParams;
  const raw = params.reference ?? params.trxref;
  const reference = typeof raw === "string" ? raw : null;
  if (!reference) return <Box tone="bad" title="No payment reference in the link" />;

  let result: Awaited<ReturnType<typeof confirmWithPaystack>>;
  try {
    result = await confirmWithPaystack(reference);
  } catch (err) {
    return (
      <Box
        tone="bad"
        title="Couldn't confirm the payment with Paystack"
        body={err instanceof Error ? err.message : undefined}
      />
    );
  }

  // Details are read as the signed-in user, so they only show for a
  // payment that belongs to the user's own school.
  const supabase = await createClient();
  const { data: payment } = await supabase
    .from("payments")
    .select("amount_kobo, invoices(description, students(full_name))")
    .eq("reference", reference)
    .maybeSingle();
  const details = payment as unknown as {
    amount_kobo: number;
    invoices: { description: string; students: { full_name: string } | null } | null;
  } | null;

  const { title, tone } = TITLES[result.outcome];
  const tx = result.transaction;
  const body =
    result.outcome === "not_paid"
      ? `Paystack says: ${tx.status}${tx.gateway_response ? ` (${tx.gateway_response})` : ""}. Nothing was marked paid.`
      : result.outcome === "duplicate_payment"
        ? "The payment is recorded and flagged for a refund. The fee stays paid once."
        : result.outcome === "amount_mismatch"
          ? `Paystack reports ${naira(tx.amount)}, which isn't the fee's amount, so the fee was not marked paid.`
          : details
            ? `${naira(details.amount_kobo)} for ${details.invoices?.students?.full_name}'s ${details.invoices?.description}, paid by ${tx.channel}.`
            : `${naira(tx.amount)} paid by ${tx.channel}.`;

  return <Box tone={tone} title={title} body={body} reference={reference} />;
}

function Box({
  tone,
  title,
  body,
  reference,
}: {
  tone: "good" | "bad" | "warn";
  title: string;
  body?: string;
  reference?: string;
}) {
  const style = {
    good: "border-emerald-200 bg-emerald-50",
    bad: "border-red-200 bg-red-50",
    warn: "border-amber-200 bg-amber-50",
  }[tone];
  return (
    <div className={`rounded-xl border p-6 ${style}`}>
      <h1 className="text-xl font-semibold text-zinc-900">{title}</h1>
      {body && <p className="mt-2 text-zinc-700">{body}</p>}
      {reference && (
        <p className="mt-4 text-xs text-zinc-500">
          Paystack reference <span className="font-mono">{reference}</span>
        </p>
      )}
    </div>
  );
}
