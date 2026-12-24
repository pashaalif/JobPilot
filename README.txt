JOBPILOT v0.16 — PERSONAL JOB APPLICATION WORKSPACE
==================================================

This version preserves the original v0.4 visual design and extends it with
English navigation, an SVG app icon, clickable application detail views, a CV library, AI document generation, professionally styled DOCX/PDF export,
contact-message drafts, follow-up suggestions, drag-and-drop poster upload, and optional Supabase cross-device sync.

V0.14–V0.16 RELEASE NOTES
------------------------
- v0.14: fixed duplicate settings/poster event bindings, date parsing, text
  line breaks, CV type selector duplication, and shared AI key rotation. Added
  IndexedDB cloud-apply snapshots and deletion tombstones.
- v0.15: fixed optional IndexedDB migration snapshots so unavailable IndexedDB
  does not block localStorage saves; migration snapshots are created only once.
  Application details now preserve unsaved form edits while adding/replacing or
  removing required documents. Vacancy extraction supports pasted job text.
  Email drafts recognize Subject/Subjek/Perihal lines, and the candidate profile
  persists under jobpilot.v15.userProfile. Added status/document-control styles
  and styling for the No Response status and required-document controls.

START HERE
----------
1. Extract the entire ZIP. Keep the cv-library folder beside index.html.
2. Open the extracted folder in Acode.
3. Open index.html using Acode Preview or a browser.
4. Open Settings and configure your provider, model, and API key(s).
5. The default Gemini model is gemini-3.1-flash-lite. You can change it.
6. Add a vacancy from a poster, by pasting text, or manually.
7. Open Documents, select the vacancy, choose a CV, and generate a draft.
8. Review and edit the draft before exporting or sending.

FEATURES
--------
- English app interface; generated content follows the vacancy language by
  default (English or Indonesian), with a manual language override.
- Drag/drop, image selection, and clipboard image paste where supported.
- Six preloaded CV PDFs (three work directions, Indonesian and English).
- Uploaded PDF/DOCX CV text extraction when browser libraries load successfully.
- AI-generated cover letters, application email, WhatsApp message, tailored CV
  content, interview prep, and follow-up messages.
- DOCX export through a browser library and PDF export through the print dialog
  (choose “Save as PDF”). These features require internet access to load the
  document libraries.
- Email and WhatsApp links open drafts; they do NOT send automatically.
- Click any application row to open its details and change its status.
- Existing application tracker and local JSON backup remain in place.


V0.13 RELEASE NOTES
-------------------
- All sidebar submenu groups are permanently expanded. Active parent and child
  navigation states are highlighted; the sidebar scrolls independently on phones.
- Communication tools now have separate pages, forms, context previews, outputs,
  and draft histories for application email, WhatsApp, interview preparation,
  follow-up email, and follow-up WhatsApp.
- AI prompts include selected CV summary/extracted text when available, verified
  profile facts, application status and dates, current date, and task instructions.
  Each tool has a context preview and readiness warnings.
- Applications include result counts, sorting, pagination, and method/follow-up
  filters. Duplicate company/title pairs trigger a confirmation warning.
- Application details show the recorded activity timeline. Backup restoration checks
  application IDs and backup section types before merging.
- CV Library is now accessible under Documents. Existing storage keys and application
  identifiers are retained to avoid a destructive data migration.

VALIDATION STATUS
-----------------
JavaScript syntax and archive integrity are checked for this release package.
Live AI provider requests, Supabase authentication/sync/conflict behavior, browser
IndexedDB recovery, and real PDF/DOCX page layout require hands-on testing in the
user's configured browser. PDF export still uses the browser print dialog; a
dedicated renderer was not added because the native layout should be evaluated first.
IndexedDB remains a mirror/recovery path alongside localStorage, not the primary
application data interface in this build.

CV LIBRARY
----------
Bundled original CVs are in cv-library/. Do not rename or move that folder if
using the app's download links. Upload newer CVs later through CV library.
Uploaded CVs are stored in browser localStorage, so keep them under 2.5 MB.
Browser storage limits vary; maintain separate copies of important files.

LANGUAGE AND ACCURACY
--------------------
The AI is instructed to preserve the vacancy's language and not invent
experience, qualifications, contact details, or achievements. Language
recognition is heuristic; choose English/Indonesian manually if detection is
wrong. Always verify extracted details, generated claims, dates, recipients,
and application instructions before sending.

IMPORTANT LIMITATIONS
---------------------
- This is a personal-use prototype. It has not been live-tested with every
  browser, API provider, router, model, or phone keyboard.
- Direct browser API requests may fail because of provider CORS restrictions.
- API keys are saved in browser localStorage and are NOT encrypted. Do not
  share the app/browser profile with keys saved; revoke exposed keys.
- DOCX/PDF export libraries are loaded from CDNs and require internet access.
- Email attachments must be added manually. WhatsApp/email drafts need your
  review and a manual send action.
- Follow-up suggestions are local hints; the app does not send messages or
  run background notifications while closed.

DATA
----
Job records use the existing JobPilot v0.4 localStorage key to preserve prior
records in the same browser. Use Export JSON before major changes.


SUPABASE CROSS-DEVICE SYNC (OPTIONAL)
-------------------------------------
The app remains local-first. Sync is opt-in and requires internet access.

1. Create a free Supabase project at https://supabase.com/ (free-plan limits and
   terms can change).
2. In the Supabase Dashboard, open SQL Editor and run supabase-setup.sql from
   this folder.
3. In Project Settings / API, copy the Project URL and the publishable key
   (or legacy anon key). Never use a service-role or secret key in this app.
4. Open JobPilot Settings on your first device. Enter the URL and publishable
   key, then press Save connection.
5. Create an account or sign in with email/password. Supabase may require email
   confirmation; confirm it before signing in if prompted.
6. Press Sync now. Open the same app on your other device, enter the same
   Supabase URL/key, and sign in to the same account.
7. Keep Export JSON backups before major changes. Use Restore from cloud only
   when you intentionally want to replace that device's local records.

Sync behavior and boundaries:
- Application records and uploaded CV-library entries (including uploaded file
  data) are synchronized in a per-user JSON payload. Very large uploaded files
  may hit request/browser/database limits; the current app limits individual
  uploaded CV files to 2.5 MB.
- AI provider settings and API keys are intentionally not synchronized.
- Bundled CV/reference PDFs remain part of the app folder and need to exist on
  each device. Uploaded CV data can sync through the payload.
- Sync runs after local edits, on manual request, and when the app becomes
  visible. It is not an offline conflict-resolution system; simultaneous edits
  on different devices can still overwrite cloud state. For best results, let
  a sync finish before editing the same application on two devices.
- The first sync merges application records by ID and keeps the record with
  the latest updatedAt/createdAt timestamp. Deletions are tracked through
  deletedIds tombstones so older copies of deleted applications, uploaded CVs,
  and supporting documents can be filtered during merge. This remains a
  prototype sync implementation; test recovery and conflict scenarios carefully.
- Authentication and row-level security are configured by the SQL script.
  Keep your account password private. The project URL and publishable/anon key
  are designed to be used by browser apps; do not paste a service-role key.
- Sync has not been tested against your live Supabase project yet. This package
  contains the client integration and SQL setup, but you must create/configure
  the project and test sign-in + sync with your own account.

REVIEW UPDATE NOTES
- Exported documents no longer include JobPilot branding.
- Cover-letter exports use compact page layout targeting one A4 page. Always check very long drafts before sending.
- Documents tab now offers document types only.
- Dashboard JP mark uses icon.svg; application details are editable.
- Dark mode toggle is available in the top bar.


V0.8 REVIEW UPDATES
-------------------
- Cover-letter exports use a restrained blue accent rule and no JobPilot branding.
  PDF print layout uses compact A4 margins and adaptive text sizing to target one page.
- Documents are limited to cover letters and tailored CV content. A separate
  Communication & Preparation page provides email, WhatsApp, interview prep,
  and follow-up generators.
- The Follow-ups page's Prepare message action opens the follow-up generator.
- Applications still in Applied status are changed to No Response after 14 days,
  checked when the app opens and when the tab becomes active. This runs client-side,
  so the app must be opened for the check to occur.
- Add a job is nested in the Dashboard sidebar dropdown; the top-bar shortcut remains.
- Expanded dark-mode styles cover communication tools, controls, modals, and other
  surfaces that previously retained light backgrounds.
- API-key encryption remains deferred.


V0.9 STORAGE NOTES
- local-db.js creates a separate IndexedDB database named jobpilot-local-db and mirrors browser records into it. It attempts to restore missing localStorage cache entries from IndexedDB at startup. Existing localStorage data is migrated before it is considered complete.
- This is local browser redundancy, not a physical/off-device backup. Browser profile deletion can still remove IndexedDB. Use Settings > Export data for a portable JSON backup. Supabase remains optional and must be configured by the user for cross-device sync.
- Generated document and communication drafts are stored with their application records, including prior text versions. Supabase sync payload includes application records, so generated content follows those records.
- Offline edits are stored locally and can be synced later using Sync now. Concurrent cross-device editing is resolved by the existing latest-updated-record merge; it is not a full field-level conflict-resolution system. Review important drafts after syncing.
- Automated live Supabase, browser printing, and external AI API tests were not performed as part of this package build.


V0.11 VALIDATION NOTES
- IndexedDB remains a local browser database/mirror; it is not an independent physical backup.
- JSON backup export and merge-based restore are provided, but restore should be tested on a copy of important data first.
- Live AI requests and Supabase multi-device sync require the user's own configuration and were not live-tested during packaging.
- Communication tools have a dedicated submenu, but share a common generator/output workspace in this build; fully isolated independent pages remain incomplete.
- PDF/DOCX layout depends on browser print behavior and external libraries; inspect exported documents before sending.


V0.13 FIXES AND VALIDATION NOTES
--------------------------------
- Fixed Additional Documents Library navigation registration.
- Fixed generator initialization: each C&P panel now has the draft-version selector expected by its script, preventing initialization from stopping before Generate handlers are bound.
- Added local browser image compression for poster and supporting-image files. PDF and other non-image files are not recompressed.
- Added application-level links between required-document checklist items and supporting-library records.
- Added edit/remove support for additional-document metadata and clearer workflow errors.
- Preserved the existing localStorage keys and application record format.
- See TESTING-v0.14.txt and REVIEW-CHECKLIST-v0.14.txt for validation status and manual test steps.

IMPORTANT
---------
Make a JSON backup before testing an upgrade with real data. Automated syntax/static checks do not prove live AI generation or Supabase behavior. Test those with your own configured browser and cloud project before relying on them.

- v0.16: added Documents hub, Saved AI Profiles with legacy migration and per-profile fallback, Instagram URL import attempt, formatted A4 preview, improved mobile navigation, canonical required-document mapping, schedule badges, and linked-document preservation.
