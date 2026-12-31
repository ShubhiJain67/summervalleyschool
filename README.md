# Summer Valley School administration

Software for running the school, built one module at a time.

| Folder | What it is | State |
| --- | --- | --- |
| `docs/admissions/` | Online admission form: the page parents and staff see | Built, not online yet |
| `admissions/`, `supabase/` | What works behind the form: sign-in, applications and documents | Built, not online yet |
| `admissions-agent-trial/` | First trial of the form, with an AI agent. It runs only inside Claude | Set aside |

What was decided, when and why is in [DECISIONS.md](DECISIONS.md).

## Admissions

Staff make a form for a parent and send its private link and 6-digit code. The parent opens the link, signs in with their mobile number and the code, fills in the form, attaches documents and submits. Staff see every application. A parent sees only their own.

The page itself is in `docs/admissions/`, so that GitHub Pages can publish it. GitHub Pages can only show pages, so sign-in, applications and documents are handled by a small function, a database and private file storage on Supabase (`supabase/`). The function's source is in `admissions/lib/`.

Run the checks: `cd admissions && npm install && npm test`. Set `TEST_DB` to an empty Postgres database with the migration applied to run them on a real database.

After changing `admissions/lib/` or `docs/admissions/shared.js`, run `npm run build` there to remake the function.

Try it on your own computer with temporary storage: `node test/serve.mjs`, then open http://localhost:8123/summervalleyschool/admissions/#setup

### Putting it online

Only after a yes, recorded in DECISIONS.md.

1. Make a free Supabase project in Mumbai (ap-south-1). The place can't be changed later.
2. Run `supabase/migrations/` and deploy the function `admissions`.
3. Add these settings to the function's secrets, never to this repository:
   - `SESSION_SECRET`: a random text of at least 32 characters
   - `SETUP_CODE`: at least 10 characters, used once by each staff member to choose a password at `#setup`
   - `STAFF_NUMBERS`: staff mobile numbers, separated by commas
   - `SITE_ORIGIN`: `https://shubhijain67.github.io`
4. Put the function's address in `docs/admissions/config.js`.
5. In the repository's settings, turn on Pages from the `main` branch, folder `/docs`.

### Limits to know

- GitHub says Pages [shouldn't be used for sensitive transactions](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https), such as sending passwords. Use it for the test with made-up details. The page can move to another host for real parents without changing the rest, apart from `SITE_ORIGIN`.
- Supabase's free plan keeps 1 GB of documents, makes no backups, and pauses after a week without use.

## Never put here

Passwords, codes, phone numbers, applications, or anyone's documents.
