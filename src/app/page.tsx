import { DemoSignIn, SignInForm } from "@/components/sign-in";

const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL;

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12">
      <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">
        Next.js 16 · Supabase · Paystack
      </p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-zinc-900">
        Two schools, one database, no leaks.
      </h1>
      <p className="mt-4 max-w-3xl text-lg text-zinc-600">
        School A and School B keep their students, fees and payments in the same Supabase
        tables. Postgres Row Level Security makes sure neither school can see or change the
        other&apos;s data, whatever the browser sends. Fees are paid through Paystack, in test
        mode.
      </p>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-zinc-900">Try it</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Both logins are public, so anyone can try them. Nothing here is real money.
        </p>
        <div className="mt-4">
          <DemoSignIn />
        </div>
      </section>

      <section className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold text-zinc-900">What to look at</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-zinc-700">
            <li>Sign in as School A and look at its students and fees.</li>
            <li>
              Open <strong>Isolation checks</strong>. Your browser, using School A&apos;s login,
              tries to read and change School B&apos;s data. The database refuses every attempt.
            </li>
            <li>
              Pay a fee with Paystack&apos;s test card. The fee turns paid only after the server
              has confirmed the charge with Paystack.
            </li>
            <li>Sign out, sign in as School B, and compare.</li>
          </ol>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold text-zinc-900">How School A is kept out of School B</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-zinc-700">
            <li>
              Every table has a <code className="font-mono">school_id</code>. Row Level Security
              is on for all of them.
            </li>
            <li>
              Each policy compares that column with the school in the user&apos;s login token
              (<code className="font-mono">app_metadata</code>, which only the server can set).
            </li>
            <li>
              The browser only holds the publishable key. The secret key stays on the server.
            </li>
          </ul>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs leading-relaxed text-zinc-100">
            {`create policy "see own school's students"
  on students for select to authenticated
  using (school_id = (select current_school_id()));`}
          </pre>
          {REPO_URL && (
            <p className="mt-4 text-sm">
              <a href={REPO_URL} className="font-medium text-zinc-900 underline">
                Read the source code and the full SQL on GitHub
              </a>
            </p>
          )}
        </div>
      </section>

      <details className="mt-10 rounded-xl border border-zinc-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-medium text-zinc-700">
          Sign in by typing the email and password
        </summary>
        <div className="mt-4">
          <SignInForm />
        </div>
      </details>
    </main>
  );
}
