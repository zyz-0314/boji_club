import { z } from 'zod';

const STORAGE_KEY = 'boji.refereeMatchDraft.v1';

const draftSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  eventName: z.string(),
  raceType: z.string(),
  role: z.enum(['first', 'second', 'main', 'assistant1', 'assistant2', 'fourth']),
  subEvent: z.string(),
  homeTeam: z.string(),
  awayTeam: z.string(),
  venue: z.string(),
  date: z.string(),
  firstHalf: z.string(),
  secondHalf: z.string(),
  halvesEdited: z.tuple([z.boolean(), z.boolean()]).optional(),
  duration: z.string(),
  actualTimeTouched: z.boolean(),
  distance: z.string(),
  avgHr: z.string(),
  maxHr: z.string(),
  calories: z.string(),
  rpe: z.number(),
  feeling: z.number(),
  journal: z.string(),
  tags: z.string(),
});

export type RefereeMatchDraft = z.infer<typeof draftSchema>;

export function loadRefereeMatchDraft(): RefereeMatchDraft | null {
  try {
    const result = draftSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function saveRefereeMatchDraft(draft: RefereeMatchDraft): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearRefereeMatchDraft(id: string): void {
  try {
    if (loadRefereeMatchDraft()?.id === id) localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The published match is independent of the local draft.
  }
}

