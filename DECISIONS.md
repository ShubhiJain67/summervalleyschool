# Decisions

What was decided for the school's software, with the date and the reason. New decisions go at the top. If a decision changes, the old one stays and is marked as replaced. "Reason not given" means nobody stated one at the time.

## Waiting for a decision

- Where the admission form runs and stores its data. Suggested: Netlify's free plan, with data in Singapore. The other choice is Supabase's free plan, with data in Mumbai.
- Whether classes run from Nursery to Class 12, as the form now assumes.
- Whether Aadhaar, PAN and documents may be given after submitting, as the form now allows. UIDAI says a school can't refuse admission for lack of Aadhaar.
- When real parents may start using it. Until then, only made-up details.

## 31 December 2026

**Use only `ShubhiJain67/summervalleyschool`.** All code changes and decisions go in this repository and nowhere else. This replaces the choice of the `rajivjaindehradun` account made minutes earlier. Reason not given.

**Keep the code and a record of decisions on GitHub.** Reason: a clear record to look back on later. *The first account chosen for this, `rajivjaindehradun`, was replaced the same day: see above.*

**Leave the AI agent out for now.** The online form still points out missing answers and documents without AI. The agent's trial is kept in case it is wanted later. Reason not given. It came just after the decision to keep everything free, when the agent was described as the hardest part to make free.

**Everything must be free.** No paid plans, paid SMS or paid AI. Reason not given. What follows from it: staff send each parent a link and code from their own WhatsApp, because automatic SMS codes cost money.

**Test with two phones first.** One number signs in as staff and another as a parent. Reason: to test the real flow.

**See it first, then go online.** The form goes online for parents only after a check of where the data is kept and who can see it, and a separate yes. Reason: it collects Aadhaar and PAN details.

**Parents can fill in the form on their own phone.** The school shares it, and the parent submits it back.

**Staff decide who is admitted.** An AI agent may take this over later, only when told to. Reason not given.

**Let an AI agent handle the first steps of admission.** *Replaced the same day: see "Leave the AI agent out for now".*

**Both parents and office staff can fill in the form.** Reason not given.

**Start with student admission.** The form is for session 2027-28 and has seven parts and eight documents.

**Delete the first marks app and start from zero.** Reason not given.

## 29 December 2026

**Build one software package for running the school.**

**Start with exam marks and report cards.** *Replaced on 31 December: the marks app was deleted and admission came first.*
