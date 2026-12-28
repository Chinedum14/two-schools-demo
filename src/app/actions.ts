"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_PASSWORD, FEE_CHOICES, schoolById } from "@/lib/demo";
import { initializeTransaction, PaystackError } from "@/lib/paystack";
import { requireBursar } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string } | undefined;

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter an email and a password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "That email and password don't match." };

  redirect("/dashboard");
}

// One-click demo sign-in for reviewers: same path as typing it in.
export async function signInAsDemo(_prev: FormState, formData: FormData): Promise<FormState> {
  const school = schoolById(String(formData.get("schoolId")));
  if (!school) return { error: "Unknown school." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: school.bursar.email,
    password: DEMO_PASSWORD,
  });
  if (error) return { error: `Demo sign-in failed: ${error.message}` };

  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  // local: everyone shares the demo logins, so end only this browser's session.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

// Adds one of the fixed fees to a student. Goes through RLS as the user:
// the insert policy refuses any school_id but the user's own, and the
// composite foreign key refuses a student from another school.
export async function addFee(formData: FormData) {
  const { supabase, schoolId } = await requireBursar();
  const fee = FEE_CHOICES.find((f) => f.key === formData.get("fee"));
  const studentId = String(formData.get("studentId") ?? "");
  if (!fee || !studentId) return;

  // The logins are public, so cap unpaid fees per student.
  const { count } = await supabase
    .from("invoices")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("status", "unpaid");
  if ((count ?? 0) >= 5) return;

  const { error } = await supabase.from("invoices").insert({
    school_id: schoolId,
    student_id: studentId,
    description: fee.description,
    amount_kobo: fee.amountKobo,
  });
  if (error) console.error("addFee refused:", error.message);

  revalidatePath("/dashboard");
}

async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// Sends the parent to Paystack to pay one invoice.
export async function payInvoice(formData: FormData) {
  const { supabase, schoolId } = await requireBursar();
  const invoiceId = String(formData.get("invoiceId") ?? "");
  if (!process.env.PAYSTACK_SECRET_KEY) redirect("/dashboard?pay=not-configured");

  // Read the invoice as the user: RLS returns nothing for another school's
  // invoice. The amount comes from the database, never from the form.
  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, school_id, amount_kobo, status, description, students(full_name, parent_email)")
    .eq("id", invoiceId)
    .maybeSingle();

  if (!invoice || invoice.school_id !== schoolId) redirect("/dashboard?pay=not-found");
  if (invoice.status === "paid") redirect("/dashboard?pay=already-paid");

  const student = Array.isArray(invoice.students) ? invoice.students[0] : invoice.students;
  if (!student) redirect("/dashboard?pay=not-found");

  // Long, unguessable and unique: Paystack refuses a reference it has
  // already seen, which stops the same payment being taken twice.
  const reference = `TS-${Date.now()}-${randomBytes(6).toString("hex")}`;

  const admin = createAdminClient();
  const { error: recordError } = await admin.from("payments").insert({
    school_id: invoice.school_id,
    invoice_id: invoice.id,
    reference,
    amount_kobo: invoice.amount_kobo,
  });
  if (recordError) redirect("/dashboard?pay=error");

  const base = await siteUrl();
  let authorizationUrl: string;
  try {
    const started = await initializeTransaction({
      email: student.parent_email,
      amountKobo: invoice.amount_kobo,
      reference,
      callbackUrl: `${base}/payments/callback`,
      cancelUrl: `${base}/dashboard?pay=cancelled`,
      metadata: {
        school_id: invoice.school_id,
        invoice_id: invoice.id,
        student: student.full_name,
        description: invoice.description,
      },
    });
    authorizationUrl = started.authorization_url;
  } catch (err) {
    const message = err instanceof PaystackError ? err.message : "Paystack could not be reached";
    await admin
      .from("payments")
      .update({ status: "failed", note: message })
      .eq("reference", reference);
    redirect(`/dashboard?pay=error`);
  }

  redirect(authorizationUrl);
}
