JOBPILOT v0.6 — PERSONAL JOB APPLICATION WORKSPACE
==================================================

This version restores the original v0.4 visual design and extends it with
English navigation, a CV library, AI document generation, DOCX/PDF export,
contact-message drafts, follow-up suggestions, and drag-and-drop poster upload.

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
- Existing application tracker and local JSON backup remain in place.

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
- Uploaded CVs stay in this browser only. They are not synced across devices.

DATA
----
Job records use the existing JobPilot v0.4 localStorage key to preserve prior
records in the same browser. Use Export JSON before major changes.
