JOBPILOT v0.1
=============

A mobile-first job application tracker prototype designed to be edited in Acode.

FILES
-----
index.html  App structure and screens
style.css   Responsive styling
app.js      Application logic and local browser storage

RUN IN ACODE
------------
1. Extract JobPilot_v0.1.zip into a folder on your phone.
2. Open the JobPilot folder in Acode.
3. Open index.html.
4. Use Acode's Preview / browser preview option to run it.
5. Try Add a job, save a sample application, change its status, refresh, and test search.
6. Use Settings > Export JSON to back up your data.

IMPORTANT STORAGE NOTE
----------------------
Data is stored in browser localStorage. Depending on how Acode preview runs, storage may
not be shared with your normal browser or may reset if the preview uses a temporary origin.
Use the same preview/browser origin when testing. Export backups regularly.

SECURITY
--------
Do not put real API keys in app.js or index.html. This version does not call an AI API.
A later version should call a secure backend/server-side proxy that stores provider keys
outside the browser.

V0.1 SCOPE
----------
- Dashboard metrics
- Add job form
- Application list with search and status filter
- Update status
- Delete application
- Browser localStorage persistence
- JSON export
- Responsive mobile layout

NOT INCLUDED YET
----------------
- AI extraction or generation
- Cloud sync or user accounts
- Automated messages
- Calendar integration
- Background notifications

Project: JobPilot
Version: 0.1
