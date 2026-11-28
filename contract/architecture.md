# Architecture

How the prototype is put together. Keep this short and update it when a decision
is made, not afterwards.

## Components

| Component | Folder | Responsibility | Owner |
| --------- | ------ | -------------- | ----- |
| Backend service | `backend/` | Game rules, deck, scoring, API | Backend |
| Frontend client | `frontend/` | Table UI, user input, rendering | Frontend |
| Visual assets | `design/` | Logo, palette, card artwork | Visual Identity |
| Test & presentation material | `docs/` | Test scenarios, slides, demo script | QA + Presentation |

## How frontend and backend communicate

`TODO` — e.g. frontend calls the JSON HTTP API defined in `api-contract.md`;
describe request flow for a single game round here.

## Tech choices

| Area | Choice | Decided by | Date |
| ---- | ------ | ---------- | ---- |
| Backend language/framework | `TODO` | `TODO` | `TODO` |
| Frontend stack | `TODO` | `TODO` | `TODO` |
| Data storage | `TODO` (in-memory unless agreed) | `TODO` | `TODO` |
| Local run method | `TODO` | `TODO` | `TODO` |

## Open decisions

- [ ] Hosting / how the demo runs on the day
- [ ] Who runs the backend during the demo
- [ ] `TODO` — add decisions as they come up
