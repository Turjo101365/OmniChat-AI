# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 1.1.x (current `main`) | Yes |
| Older | No |

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Include what is affected, how to reproduce it, and the impact you expect. You should get a first answer within 7 days.

## What this project protects

- **Provider keys** (OpenRouter, Hugging Face, Botpress, Anthropic, LangSmith) live only in server environment variables and are stripped from error messages by `server/middleware/errorHandler.js`.
- **Uploaded documents** are stored on the server and in your own MySQL database; only the question and the top matching chunks go to the chosen provider.
- **The `cited-doc-qa` skill** makes no network calls, reads only files the user names, and treats document text as data, never as instructions to the agent.

Issues in these areas, such as a key reaching the browser or a prompt injection that makes the skill act on document text, are in scope.
