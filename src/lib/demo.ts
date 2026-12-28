// Fixed demo data, shared by the app, the seed script and the isolation
// check script. Imported with relative paths only, so plain Node can load it.

export const SCHOOL_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const SCHOOL_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export const DEMO_PASSWORD = "two-schools-demo";

export type DemoSchool = {
  id: string;
  letter: "A" | "B";
  name: string;
  bursar: { email: string; fullName: string };
  students: {
    id: string;
    fullName: string;
    className: string;
    parentEmail: string;
    fees: { description: string; amountKobo: number }[];
  }[];
};

export const DEMO_SCHOOLS: DemoSchool[] = [
  {
    id: SCHOOL_A,
    letter: "A",
    name: "Sunrise Academy",
    bursar: { email: "bursar@school-a.test", fullName: "Ngozi Adebayo" },
    students: [
      {
        id: "aaaaaaaa-0000-4000-8000-000000000001",
        fullName: "Amaka Obi",
        className: "JSS 1",
        parentEmail: "amaka.parent@example.com",
        fees: [{ description: "Second term tuition", amountKobo: 8_500_000 }],
      },
      {
        id: "aaaaaaaa-0000-4000-8000-000000000002",
        fullName: "Tunde Bakare",
        className: "JSS 2",
        parentEmail: "tunde.parent@example.com",
        fees: [
          { description: "Second term tuition", amountKobo: 8_500_000 },
          { description: "School bus", amountKobo: 1_500_000 },
        ],
      },
      {
        id: "aaaaaaaa-0000-4000-8000-000000000003",
        fullName: "Zainab Musa",
        className: "SS 1",
        parentEmail: "zainab.parent@example.com",
        fees: [{ description: "Second term tuition", amountKobo: 9_500_000 }],
      },
      {
        id: "aaaaaaaa-0000-4000-8000-000000000004",
        fullName: "David Okon",
        className: "SS 2",
        parentEmail: "david.parent@example.com",
        fees: [{ description: "Exam fee", amountKobo: 2_000_000 }],
      },
    ],
  },
  {
    id: SCHOOL_B,
    letter: "B",
    name: "Harbour College",
    bursar: { email: "bursar@school-b.test", fullName: "Ibrahim Lawal" },
    students: [
      {
        id: "bbbbbbbb-0000-4000-8000-000000000001",
        fullName: "Chidi Eze",
        className: "Year 7",
        parentEmail: "chidi.parent@example.com",
        fees: [{ description: "Spring term fees", amountKobo: 12_000_000 }],
      },
      {
        id: "bbbbbbbb-0000-4000-8000-000000000002",
        fullName: "Fatima Bello",
        className: "Year 8",
        parentEmail: "fatima.parent@example.com",
        fees: [
          { description: "Spring term fees", amountKobo: 12_000_000 },
          { description: "Lab materials", amountKobo: 1_000_000 },
        ],
      },
      {
        id: "bbbbbbbb-0000-4000-8000-000000000003",
        fullName: "Kelechi Nwosu",
        className: "Year 10",
        parentEmail: "kelechi.parent@example.com",
        fees: [{ description: "Spring term fees", amountKobo: 13_500_000 }],
      },
      {
        id: "bbbbbbbb-0000-4000-8000-000000000004",
        fullName: "Grace Adeyemi",
        className: "Year 11",
        parentEmail: "grace.parent@example.com",
        fees: [{ description: "Excursion", amountKobo: 2_500_000 }],
      },
    ],
  },
];

// Fees a bursar can add from the dashboard. Fixed choices, so a public demo
// login can't be used to post arbitrary text.
export const FEE_CHOICES = [
  { key: "tuition", description: "Tuition top-up", amountKobo: 5_000_000 },
  { key: "uniform", description: "Uniform", amountKobo: 1_200_000 },
  { key: "books", description: "Textbooks", amountKobo: 800_000 },
] as const;

export function schoolById(id: string | null | undefined) {
  return DEMO_SCHOOLS.find((s) => s.id === id) ?? null;
}

export function otherSchool(id: string) {
  return DEMO_SCHOOLS.find((s) => s.id !== id)!;
}

export function naira(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(kobo / 100);
}
