// Each school gets its own colour, so it's obvious whose data is on screen.
export const SCHOOL_THEME = {
  A: {
    badge: "bg-amber-100 text-amber-900 ring-amber-200",
    bar: "bg-amber-500",
    button: "bg-amber-600 hover:bg-amber-700 focus-visible:outline-amber-600",
    soft: "bg-amber-50 border-amber-200",
    text: "text-amber-800",
  },
  B: {
    badge: "bg-sky-100 text-sky-900 ring-sky-200",
    bar: "bg-sky-500",
    button: "bg-sky-600 hover:bg-sky-700 focus-visible:outline-sky-600",
    soft: "bg-sky-50 border-sky-200",
    text: "text-sky-800",
  },
} as const;
