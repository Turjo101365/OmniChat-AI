# Contributing to OmniChat AI

Thanks for helping. Bug reports, fixes, docs and new provider integrations are all welcome.

## Ways to help

- **Report a bug** with the [bug report form](https://github.com/Turjo101365/OmniChat-AI/issues/new?template=bug_report.yml).
- **Suggest a feature** with the [feature request form](https://github.com/Turjo101365/OmniChat-AI/issues/new?template=feature_request.yml).
- **Send a pull request** for an open issue, or open an issue first for anything larger than a small fix.
- **Security problems** go to [SECURITY.md](SECURITY.md), never a public issue.

## Set up

```bash
git clone https://github.com/Turjo101365/OmniChat-AI.git
cd OmniChat-AI
cp .env.example .env          # add OPENROUTER_API_KEY and/or HF_TOKEN
docker compose up -d          # MySQL on 3309 (optional: without it the server uses an in-memory store)
npm install && (cd server && npm install)
npm run dev:all               # SPA on :5173, API on :5002
```

## Before you open a pull request

Run the same checks as CI (`.github/workflows/ci.yml`):

```bash
cd server && npm test && cd ..                                  # server tests, no MySQL or keys needed
npm run build                                                    # frontend build
npx playwright install chromium && npm run test:e2e              # end-to-end tests (after the build)
docker build -t omnichat-ai .                                    # if you changed the Dockerfile
cd skills/cited-doc-qa && python3 -m unittest discover -s tests  # if you changed the skill
python3 scripts/eval.py                                          # retrieval evals for the skill
```

## Guidelines

- Keep provider keys on the server. Nothing secret may reach the browser, the database or the repository.
- Document answers must stay grounded: if you change the RAG prompt, retriever or chunking, keep the "answer only from the provided context" rule and add or update a test in `server/tests/`.
- One topic per pull request, with a short description of what a user would see before and after.
- Match the existing style; there is no formatter config, so follow the file you are editing.
- Add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased".

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). By taking part you agree to it.

## License

By contributing you agree that your contributions are released under the [MIT License](LICENSE).
