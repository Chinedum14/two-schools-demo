import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./keys";

// The secret key skips Row Level Security. It is used in two places only:
// recording a payment before sending the parent to Paystack, and settling
// it once Paystack has confirmed the money. Both filter by school
// themselves. "server-only" makes the build fail if this file is ever
// imported into browser code.
export function createAdminClient() {
  const secret =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set");

  return createClient(SUPABASE_URL, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
