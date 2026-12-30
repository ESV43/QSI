# Quizchella 2.0

A static QSI festival site backed by a Google Form, Google Sheets and a spreadsheet-bound Apps Script. The site works as a placeholder without a backend; no participant data is fabricated.

## Set up the spreadsheet and form

1. Create a Google spreadsheet owned by the QSI account. Open **Extensions → Apps Script**, replace the default code with `apps-script/Code.gs`, save, and set the script's time zone to the fest's time zone.
2. Run `setupQuizchella` once, grant the requested permissions, then reload the spreadsheet. This creates the tabs, initial rules and installable triggers. Do not rename headers or tabs. Run setup only after the script is bound to the intended spreadsheet.
3. Add each authorized editor's Google email in `Admins`. Restrict spreadsheet editing to trusted admins. Protect the `Verification`, `Audit` and `Admins` sheets from ordinary editors; keep the spreadsheet and form-response sheet private. The admin list controls the approval menu, not access to the underlying spreadsheet.
4. Add a unique, stable `quizId` for every quiz in `Schedule`. Set `countsForBonus` to TRUE for every quiz that counts towards attending the whole edition; leave it FALSE for non-quiz events or cancelled quizzes. Update the schedule before submissions begin: adding or removing a qualifying quiz changes the bonus calculation. Each quiz must have a different ID, even on the same day.
5. Create a Google Form with required questions named **Name**, **Register number**, **Batch**, and **Quiz**. For Quiz, use a dropdown whose choices are the quiz names from the `name` column in Schedule. The sync menu copies quiz names into the form. Each name and quizId must be unique. Avoid renaming a quiz while participants are submitting the form, because responses using its former name cannot be matched automatically. Later direct edits to Schedule trigger a sync. Formula changes, script edits and structural changes may not trigger it, so use the sync menu and check the form after such changes. Link the form's responses to this spreadsheet using the Form's Responses tab. Keep “Limit to 1 response” off. After linking, reload the spreadsheet and select **Quizchella → Set up result and volunteering questions** as a form editor. This adds required result and volunteering questions and syncs the quiz dropdown. Run this after adding at least one quizId to Schedule. Keep the title and options unchanged. If you are upgrading an existing script, authorize the new Forms permission and check the installable triggers after updating.
6. Put the form's public URL in `Settings` next to `formUrl`. Put the shareable Quizchella 1.0 leaderboard image or page URL next to `archiveUrl` when available. For gallery images, add a direct publicly accessible HTTPS image URL and caption to `Gallery`. A normal Google Drive sharing page is not itself a direct image URL; test the URL in a private browser window. Only publish images you have permission to share.
7. Deploy Apps Script as a **web app**, executing as the owner and accessible to anyone, so the public website can read its JSON. The endpoint deliberately publishes only event details, names, batches, points, gallery URLs and the two public links. Never expose the spreadsheet or form-response sheet publicly. Review the endpoint's output yourself before sharing it. Apps Script deployment and Google account policies can affect availability.
8. Put the resulting web app URL in `config.js` as `apiUrl`. Push the files to GitHub and enable GitHub Pages for the repository. Redeploy the Apps Script web app after backend code changes. The site polls the endpoint every 60 seconds by default; updates are not guaranteed to be instantaneous.

## Admin dashboard

After updating the bound script, run `setupQuizchella` and reload the sheet. The **Admin Dashboard** tab shows first, second and third place, all finalists, setters and volunteers for each scheduled quiz. Participants are shown with their batch and register number for private admin review. This is a generated summary. Make corrections in `Results` or `Participants`, not in the dashboard. It refreshes after form submissions and direct edits to the schedule, participants, attendance or results. For formula changes, script changes, structural changes, or if a refresh fails, use **Quizchella → Refresh admin dashboard**. The first result row per participant and quiz is used and duplicate result rows are flagged. Finalists include participants with a top-three placement. Verification remains a single status for the whole leaderboard, managed with **Quizchella → Approve leaderboard**. Keep the spreadsheet private.

## Everyday operation

- Participants submit the form once for each quiz. Repeated submissions with the same register number and quiz ID create only one attendance record. Register numbers are trimmed and made uppercase for matching; internal spelling differences are not automatically corrected. Each unique person and quiz gets one record, including admins.
- A repeat submission whose name or batch differs flags `needsReview` in `Participants`; it does not overwrite the original details. The attendance is still recorded. Review the private Google Form response sheet to resolve conflicts. Entries with an unknown quiz name fail processing and must be corrected manually from the response sheet.
- Choose a result or role and answer the separate volunteering question. Submit once after results are announced. Each teammate submits individually. The first accepted submission records attendance plus a row in `Results`. Prelims-only earns attendance. Finalists earn attendance and finals points. A top-three placement earns the corresponding placement points instead of finals points. Setters and volunteers earn attendance plus their selected role. All seven choices count toward the all-quizzes bonus.
- For other overlapping roles or corrections, edit that same `Results` row. Use TRUE for `finalist`, `setter` and `volunteer` as appropriate. Placement 1, 2 or 3 excludes finals points even if the finalist flag is on. When removing a placement, clear the finalist flag too if needed. Repeat submissions cannot override an existing attendance or result. Add missing results for attendance recorded before the dropdown was installed manually.
- Change point values and TRUE/FALSE flags in `Rules`. Supported keys are `attendance`, `all_quizzes`, `finalist`, `first`, `second`, `third`, `setter` and `volunteer`. New kinds of conditions require code changes. The sample values are from the old poster and must be reviewed for this edition. Changing a rule recalculates the entire edition.
- Attendance, schedule, participant, result and rule edits mark the standings **TO BE VERIFIED**. An admin listed in `Admins` can use **Quizchella → Approve leaderboard**. If Google does not return the editor's email, approval is refused. Later relevant edits or new attendance mark it unverified again. The label covers the whole leaderboard, not an individual quiz. Changes are visible before approval. Script/API edits and changes made while triggers are disabled may not fire edit triggers; check verification after such operations.
- Equal totals share competition rank (for example 1, 1, 3). The all-quizzes bonus is awarded once only when at least one qualifying quiz is configured and all qualifying quiz IDs have attendance records. The leaderboard is for bragging rights.

## Before using for a real fest

Test with a separate spreadsheet and form: submit the same person twice for one quiz, submit for two quizzes on one day, enter tied results and a team result, change a rule, approve, then edit a result and check that the verification label returns. Check identity mismatches and cancelled quizzes. The audit tab records edits but not previous cell values, and Google Sheets version history is the recovery source. This starter does not provide a complete audit trail, automated duplicate-result warnings, automatic recovery of failed form submissions, or protection against impersonation in the form. Establish who reviews responses and use Google Sheets version history and backups for corrections. Host a separate spreadsheet and deployment for each edition to preserve historical results.

## Local preview

Run `python3 -m http.server 8000` in this folder and visit `http://localhost:8000`. With no configured API URL, the site displays empty-state content.

## Instagram strip

Use Meta's Instagram API with Instagram Login for the QSI professional account.
Authorize @qsi_iisertvm with instagram_business_basic in the Meta app.
In Apps Script → Project Settings → Script properties, add IG_USER_ID
(the numeric Instagram account ID) and IG_TOKEN (the long-lived Instagram user
access token). Keep these out of config.js, Sheets and GitHub. Only trusted
people should have script editor access because editors can access properties.

Run setupQuizchella again to store the spreadsheet ID for web requests and
grant URL Fetch permission. Update the existing web app deployment to the new
version. Set apiUrl in config.js to its /exec URL. Check that the public JSON
contains an instagram array with QSI post links and image URLs.
The six latest post covers are cached for up to 30 minutes. Renew the token
before expiry. When access fails the website falls back to the profile link.
