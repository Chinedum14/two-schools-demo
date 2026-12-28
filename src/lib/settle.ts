import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyTransaction, type VerifiedTransaction } from "@/lib/paystack";

export type SettleOutcome =
  | "settled"
  | "already_settled"
  | "duplicate_payment"
  | "amount_mismatch"
  | "unknown_reference"
  | "not_paid";

// Asks Paystack itself whether the charge went through (never trusting the
// browser's redirect or a webhook body alone), then settles it in one
// database transaction. Called by the payment callback and the webhook;
// whichever arrives second finds it already settled.
export async function confirmWithPaystack(
  reference: string,
): Promise<{ outcome: SettleOutcome; transaction: VerifiedTransaction }> {
  const transaction = await verifyTransaction(reference);
  const admin = createAdminClient();

  if (transaction.status !== "success" || transaction.currency !== "NGN") {
    if (transaction.status === "failed") {
      await admin
        .from("payments")
        .update({ status: "failed", note: transaction.gateway_response })
        .eq("reference", reference)
        .eq("status", "pending");
    }
    return { outcome: "not_paid", transaction };
  }

  const { data, error } = await admin.rpc("settle_payment", {
    p_reference: transaction.reference,
    p_amount_kobo: transaction.amount,
    p_paystack_id: transaction.id,
    p_channel: transaction.channel,
    p_paid_at: transaction.paid_at ?? new Date().toISOString(),
  });
  if (error) throw new Error(`settle_payment failed: ${error.message}`);

  return { outcome: data as SettleOutcome, transaction };
}
