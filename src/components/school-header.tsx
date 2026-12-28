import Link from "next/link";
import { signOut } from "@/app/actions";
import { SCHOOL_THEME } from "@/lib/theme";

export function SchoolHeader({
  letter,
  schoolName,
  bursarName,
  active,
}: {
  letter: "A" | "B";
  schoolName: string;
  bursarName: string;
  active: "fees" | "isolation";
}) {
  const theme = SCHOOL_THEME[letter];
  const tab = (key: typeof active) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${
      active === key ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"
    }`;

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className={`h-1 ${theme.bar}`} />
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ring-1 ${theme.badge}`}
          >
            {letter}
          </span>
          <div className="leading-tight">
            <p className="font-semibold text-zinc-900">{schoolName}</p>
            <p className="text-xs text-zinc-500">School {letter} · signed in as {bursarName}, bursar</p>
          </div>
        </div>
        <nav className="flex gap-1">
          <Link href="/dashboard" className={tab("fees")}>
            Fees
          </Link>
          <Link href="/isolation" className={tab("isolation")}>
            Isolation checks
          </Link>
        </nav>
        <form action={signOut} className="ml-auto">
          <button
            type="submit"
            className="rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100"
          >
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}
