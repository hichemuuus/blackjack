# Contributing

## Contributors

BLACKJACK is developed by the contributors listed in [`LICENSE`](LICENSE):

- [hichemuuus](https://github.com/hichemuuus)
- khadija_rfs ([@fuanaaa](https://github.com/fuanaaa))
- Azln ([@Azln0](https://github.com/Azln0))
- [critiveneines-ux](https://github.com/critiveneines-ux)
- Bouakili_Nesrine ([@DevNessrine-3134](https://github.com/DevNessrine-3134))
- BENDAHA Ahmed ([@goldahmed15](https://github.com/goldahmed15))
- [Kacemkd7](https://github.com/Kacemkd7)
- Rayaine (@MECHRANE-Rayaine-Karim)
- [rine251](https://github.com/rine251)

## Setup

```bash
git clone https://github.com/hichemuuus/blackjack.git
cd blackjack
```

Install the backend and frontend dependencies as described in the
[README](README.md#getting-started).

## Development workflow

1. Create a focused branch from `main`.
2. Keep changes small and limited to the relevant area.
3. Update documentation when behavior or the mathematical model changes.
4. Open a pull request into `main`.

## Before opening a pull request

Run the checks locally:

```bash
cd backend
.venv/bin/python tests/smoke_test.py

cd ../frontend
npm run build
```

Also confirm that:

- no `.env` files, credentials, local databases or build output are committed;
- the optimizer still satisfies all six hard constraints;
- the README and [`docs/model.md`](docs/model.md) remain accurate.

## Commit messages

Use a short, imperative summary, for example:

```text
feat: add per-resource reserve usage to results
fix: reject zero machine capacity
docs: document the decoding strategy
```

## Pull requests

Describe what changed, why it changed, and how it was tested. Include the commands
you ran and any behavior that reviewers should verify manually.

## Reporting issues

Include the branch or commit, the steps to reproduce, the expected result and the
actual result. Do not include secrets or personal data in reports.
