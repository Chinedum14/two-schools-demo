"use client";

import { useActionState } from "react";
import { signIn, signInAsDemo } from "@/app/actions";
import { DEMO_PASSWORD, DEMO_SCHOOLS } from "@/lib/demo";
import { SCHOOL_THEME } from "@/lib/theme";
import { SubmitButton } from "./submit-button";

export function DemoSignIn() {
  const [state, action] = useActionState(signInAsDemo, undefined);

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {DEMO_SCHOOLS.map((school) => {
          const theme = SCHOOL_THEME[school.letter];
          return (
            <form
              key={school.id}
              action={action}
              className={`flex flex-col gap-3 rounded-xl border p-5 ${theme.soft}`}
            >
              <input type="hidden" name="schoolId" value={school.id} />
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full font-bold ring-1 ${theme.badge}`}
                >
                  {school.letter}
                </span>
                <div>
                  <p className="font-semibold text-zinc-900">School {school.letter}</p>
                  <p className="text-sm text-zinc-600">{school.name}</p>
                </div>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-zinc-500">Email</dt>
                <dd className="font-mono text-zinc-900">{school.bursar.email}</dd>
                <dt className="text-zinc-500">Password</dt>
                <dd className="font-mono text-zinc-900">{DEMO_PASSWORD}</dd>
              </dl>
              <SubmitButton className={theme.button} pendingText="Signing in…">
                Sign in as School {school.letter}&apos;s bursar
              </SubmitButton>
            </form>
          );
        })}
      </div>
      {state?.error && <p className="mt-3 text-sm text-red-700">{state.error}</p>}
    </div>
  );
}

export function SignInForm() {
  const [state, action] = useActionState(signIn, undefined);

  return (
    <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="flex flex-1 flex-col gap-1 text-sm">
        <span className="text-zinc-600">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          className="rounded-md border border-zinc-300 px-3 py-2 text-zinc-900"
        />
      </label>
      <label className="flex flex-1 flex-col gap-1 text-sm">
        <span className="text-zinc-600">Password</span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="rounded-md border border-zinc-300 px-3 py-2 text-zinc-900"
        />
      </label>
      <SubmitButton className="bg-zinc-900 py-2 hover:bg-zinc-700" pendingText="Signing in…">
        Sign in
      </SubmitButton>
      {state?.error && <p className="text-sm text-red-700 sm:basis-full">{state.error}</p>}
    </form>
  );
}
