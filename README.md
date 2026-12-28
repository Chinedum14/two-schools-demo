# Two Schools

Two schools share one Supabase database. Row Level Security stops either school seeing or changing the other's data. Parents pay fees through Paystack.

Built with Next.js 16 (App Router, Server Actions), Supabase (Postgres, Auth, RLS) and Paystack (test mode).

**Live demo:** https://two-schools-demo.vercel.app. Both demo logins are on the home page.

## Keeping School A out of School B

The database enforces this, not the app code. All of it is in [`supabase/migrations/20261225000000_init.sql`](supabase/migrations/20261225000000_init.sql).

1. **Every school table has a `school_id`.** That covers `students`, `invoices`, `payments` and `school_members`.
2. **RLS is on for every table.** Each policy compares the row's `school_id` with the school in the user's JWT:
   ```sql
   create function current_school_id() returns uuid language sql stable as $$
     select nullif(auth.jwt() -> 'app_metadata' ->> 'school_id', '')::uuid
   $$;

   create policy "edit own school's students" on students
     for update to authenticated
     using      (school_id = (select current_school_id()))   -- rows you may touch
     with check (school_id = (select current_school_id()));  -- what a row may become
   ```
   - The school comes from `app_metadata`, which only the server can write. Users can edit `user_metadata` themselves, so it's never used for access.
   - `(select …)` makes Postgres work the function out once per query instead of once per row.
3. **Writes are narrower than reads.**
   - Invoices have no update policy, so nobody can mark a fee paid by hand.
   - Payments have no insert or update policy.
   - Only `settle_payment()` changes them. Only the server's secret key can run it, and only after Paystack confirms the charge.
4. **Composite foreign keys.** `invoices (student_id, school_id) → students (id, school_id)`, and the same for payments. A row can't point at another school's row, even when written with the secret key, which skips RLS.
5. **The view respects RLS.** `school_totals` is created `with (security_invoker = true)`. Without that, a view runs as its owner and would show every school's totals.
6. **Keys.** The browser only gets the publishable key. The secret key is imported only from `server-only` modules, so the build fails if browser code ever imports it.
7. **Signed-out visitors get nothing.** `anon` has no table grants at all.

### Proving it

- **In the app:** the **Isolation checks** page runs ten attempts on the other school from your browser, using your real session. Examples: reading its students, inserting into it, moving your own student into it, marking fees paid, calling the server-only function. Each attempt must come back blocked.
- **From the command line:** `npm run check:isolation` signs in as each school and runs the same checks ([`src/lib/isolation-checks.ts`](src/lib/isolation-checks.ts)). It exits 1 if anything gets through.

## Paystack

| Step | Where |
|---|---|
| The bursar clicks **Pay**. The server reads the invoice as the user (RLS) and takes the amount from the database, never from the form. It records a pending payment with a unique reference, then calls `POST /transaction/initialize`. | [`src/app/actions.ts`](src/app/actions.ts) `payInvoice` |
| The parent pays on Paystack's checkout page. | Paystack |
| Paystack redirects back. The server calls `GET /transaction/verify/:reference` rather than trusting the redirect. | [`src/app/payments/callback/page.tsx`](src/app/payments/callback/page.tsx) |
| Paystack also sends a `charge.success` webhook. It's checked with HMAC-SHA512 of the raw body (`x-paystack-signature`) and a timing-safe compare, then confirmed with the verify API too. | [`src/app/api/paystack/webhook/route.ts`](src/app/api/paystack/webhook/route.ts) |
| Both paths call `settle_payment()`. That function locks the payment row and checks the paid amount matches. It is safe to call twice, and if a fee is paid twice it flags the second payment for a refund. | [`settle_payment` in the migration](supabase/migrations/20261225000000_init.sql) |

Test card: `4084 0840 8408 4081`, CVV `408`, any future expiry date.

## Run it yourself

```bash
npm install
cp .env.example .env.local        # fill in Supabase and Paystack keys
npx supabase db push              # or paste the migration into the SQL editor
npm run seed                      # two schools, two bursar logins, students, fees
npm run check:isolation           # RLS checks against your project
npm run dev
```

In Supabase, switch off public sign-ups (Authentication > Sign In / Providers). The seed script creates the only accounts.

For the webhook, set `https://<your-site>/api/paystack/webhook` as the Test Webhook URL in Paystack (Settings > API Keys & Webhooks).

## Files

```
supabase/migrations/…_init.sql   tables, RLS policies, view, settle_payment()
src/proxy.ts                     refreshes the Supabase session; guards the school pages
src/lib/session.ts               the signed-in bursar and school, from the verified JWT
src/lib/supabase/                browser, server (as the user) and admin (secret key) clients
src/lib/paystack.ts              initialize, verify, webhook signature
src/lib/settle.ts                verify with Paystack, then settle_payment()
src/lib/isolation-checks.ts      the RLS checks, shared by the page and the script
src/app/dashboard/               students, fees, payments
src/app/isolation/               runs the checks in the browser
scripts/seed.mts                 demo data (uses the secret key, runs locally)
scripts/check-isolation.mts      the RLS checks from the command line
```
