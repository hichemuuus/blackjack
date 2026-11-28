# API Contract

Single source of truth for the backend/frontend interface. Every endpoint used by
the frontend must appear here before implementation starts. Changes need the
Tech Lead's approval.

## Conventions

- Base URL: `TODO` (e.g. `http://localhost:8000/api`)
- Content type: `application/json`
- Auth: `TODO` (none for the workshop prototype unless agreed)
- Error shape: `{ "error": "<code>", "message": "<human readable>" }`

## Endpoints

| Method | Path | Request | Response | Errors | Owner |
| ------ | ---- | ------- | -------- | ------ | ----- |
| `POST` | `/games` | `{}` | `201` `{ "gameId": "string", "state": "..." }` | `500` internal error | Backend |

<!-- Add one row per endpoint. Keep "Owner" as the team responsible for the implementation. -->

## Status

`DRAFT` — not yet agreed by Backend and Frontend.
