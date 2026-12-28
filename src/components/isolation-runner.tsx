"use client";

import { useEffect, useState } from "react";
import { runIsolationChecks, type CheckResult } from "@/lib/isolation-checks";
import { createClient, createSignedOutClient } from "@/lib/supabase/browser";

export function IsolationRunner({
  mySchoolId,
  otherSchoolId,
  myStudentId,
  otherStudentId,
  otherLabel,
}: {
  mySchoolId: string;
  otherSchoolId: string;
  myStudentId: string;
  otherStudentId: string;
  otherLabel: string;
}) {
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    runIsolationChecks(createClient(), createSignedOutClient(), {
      mySchoolId,
      otherSchoolId,
      myStudentId,
      otherStudentId,
    })
      .then((r) => !cancelled && (setResults(r), setError(null)))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [mySchoolId, otherSchoolId, myStudentId, otherStudentId, round]);

  const passed = results?.filter((r) => r.passed).length ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {results ? (
          <p
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              passed === results.length ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
            }`}
          >
            {passed} of {results.length} attempts on {otherLabel} were blocked
          </p>
        ) : (
          <p className="text-sm text-zinc-500">Running the checks in your browser…</p>
        )}
        <button
          type="button"
          onClick={() => {
            setResults(null);
            setRound((n) => n + 1);
          }}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50"
        >
          Run again
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

      {results && (
        <ol className="mt-4 space-y-3">
          {results.map((r) => (
            <li key={r.title} className="rounded-xl border border-zinc-200 bg-white p-4">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                    r.passed ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                  }`}
                >
                  {r.passed ? "BLOCKED" : "LEAKED"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-zinc-900">{r.title}</p>
                  <pre className="mt-2 overflow-x-auto rounded-md bg-zinc-900 px-3 py-2 text-xs text-zinc-100">
                    {r.code}
                  </pre>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-zinc-500">Expected</dt>
                    <dd className="text-zinc-800">{r.expected}</dd>
                    <dt className="text-zinc-500">Got</dt>
                    <dd className="break-words font-mono text-xs leading-5 text-zinc-800">{r.got}</dd>
                  </dl>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
