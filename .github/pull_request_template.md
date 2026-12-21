## What changes

Before:

After:

## How it was checked

- [ ] `cd server && npm test`
- [ ] `npm run build`
- [ ] Skill changed: `python3 -m unittest discover -s tests` and `python3 scripts/eval.py` in `skills/cited-doc-qa`
- [ ] No API keys or personal data in the diff
- [ ] Line added to `CHANGELOG.md` under "Unreleased"
