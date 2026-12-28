import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// The signed-in bursar and their school, read from the verified JWT.
// Every page and action that touches school data starts here.
export async function requireBursar() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims) redirect("/");

  const schoolId = claims.app_metadata?.school_id as string | undefined;
  if (!schoolId) redirect("/");

  return {
    supabase,
    userId: claims.sub,
    email: (claims.email as string | undefined) ?? "",
    schoolId,
  };
}
