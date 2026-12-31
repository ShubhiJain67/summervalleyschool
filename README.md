# Summer Valley School administration

Software for running the school, built one module at a time.

| Folder | What it is | State |
| --- | --- | --- |
| `admissions/` | Online admission form, with sign-in for staff and parents | Built, not online yet |
| `admissions-agent-trial/` | First trial of the form, with an AI agent. It runs only inside Claude | Set aside |

What was decided, when and why is in [DECISIONS.md](DECISIONS.md).

## Admissions

Staff make a form for a parent and send its private link and 6-digit code. The parent opens the link, signs in with their mobile number and the code, fills in the form, attaches documents and submits. Staff see every application. A parent sees only their own.

Run the checks: `cd admissions && npm install && npm test`

Try it on your own computer with temporary storage: `node test/serve.mjs`, then open http://localhost:8123/#setup

It is made for Netlify, with `admissions` as the base folder. It needs these settings there, never in this repository:

- `SESSION_SECRET`: a random text of at least 32 characters
- `SETUP_CODE`: at least 10 characters, used once by each staff member to choose a password at `/#setup`
- `STAFF_NUMBERS`: staff mobile numbers, separated by commas

## Never put here

Passwords, codes, phone numbers, applications, or anyone's documents.
