/**
 * Canonical AI context budgets. Docs should point here instead of repeating numbers.
 * Rules: docs/03-ai/context-and-tools.md §2 and docs/03-ai/features.md §2.3.
 */
export const AI_BUDGETS = {
  notesChars: 2000,
  titleChars: 200,
  recentActivities: 10,
  recentRaces: 5,
  raceWindowDays: 365,
  maxToolRounds: 2,
  maxCallsPerRound: 6,
  maxToolResultChars: 12_000,
  improvementAreasInDetail: 8,
  summaryNoteChars: 120,
  recentNoteChars: 80,
  maxImagesPerMessage: 3,
  imageMaxEdge: 1280,
  imageMaxFileBytes: 20 * 1024 * 1024,
} as const;
