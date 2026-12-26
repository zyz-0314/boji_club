# Boji Club — AI working notes

**Cold start: read `AI-BRIEF.md` first.** It is the only always-on context. Everything below is a pointer.

## Read code before docs

Normative rules live in executable code and are enforced by tests. Do not load `docs/02-data/*` or `docs/03-ai/context-and-tools.md` to implement a change; read the module and its test instead. Run `npm test` to see the current contract.

## Source of truth

| Area | Code | Tests |
| --- | --- | --- |
| Activity / race schema | `src/core/models/activity.ts` | `tests/db/repositories.test.ts` |
| Plan model / constraints | `src/core/models/plan.ts`, `src/core/plans/constraints.ts` | `tests/plans/constraints.test.ts` |
| Race type catalog / ordering | `src/core/models/raceTypes.ts`, `src/core/raceTypes/order.ts` | `tests/spec/raceOrder.test.ts` |
| Dedupe thresholds | `src/core/import/dedupe.ts` | `tests/import/dedupe.test.ts` |
| AI context budgets | `src/core/ai/budgets.ts` | `tests/ai/budgets.test.ts` |
| AI tool loop / tools | `src/core/ai/orchestrator.ts`, `src/core/ai/tools/` | `tests/ai/*.test.ts` |
| Profile / records | `src/core/models/profile.ts`, `src/core/profile/`, `src/core/records/` | `tests/profile/*.test.ts` |
| Gym catalog / muscle map | `src/core/gym/` | `tests/gym/muscleLoad.test.ts` |
| GitHub sync | `src/core/sync/` | `tests/sync/*.test.ts` |
| i18n keys | `src/core/i18n/*.json` | `tests/i18n/parity.test.ts` |

## Read docs only for intent

- Product choices, personas, roadmap: `docs/00-overview.md`, `docs/01-product/`
- UX flow and visual direction: `docs/04-ux/`, `DESIGN.md`
- Prompt behaviour: `src/core/ai/prompts/`, `docs/03-ai/coach-prompt.md`
- Open questions: `docs/00-overview.md` §11

Everything else is either code-backed (don't read) or generated (`node scripts/audit-context.mjs`).
The audit report `docs/07-audit/context-audit.md` shows which sections are redundant and which still matter.

## Commands

```powershell
npm run typecheck
npm test
npm run audit
```
