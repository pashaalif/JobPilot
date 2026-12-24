JOBPILOT v0.5 — PERSONAL WORKFLOW BUILD
======================================

Included workflows
1. Capture listings manually; upload/paste a poster and ask Gemini or an OpenAI-compatible multimodal API to extract fields. Review the result before saving.
2. Generate tailored CV content, cover letters, application emails, interview practice, and follow-up drafts using your real profile and a selected listing.
3. Track statuses, search/filter/sort, edit records, and back up/restore application data.
4. Log recruiter communication and create interview, deadline, follow-up, and task reminders. Export unfinished reminders to .ics for your calendar.
5. Lightweight automation rules: suggest follow-ups for applications with no response and surface approaching deadlines. Suggestions run when the app is open; nothing sends messages automatically.

RUN ON ANDROID / ACODE
1. Extract this ZIP into a folder.
2. Open index.html in Acode Preview or your browser.
3. Open Pengaturan, choose provider, model, add API key, then save and test.
4. Gemini provider: use a model ID available to your AI Studio key. OpenAI-compatible provider: set API base URL (OpenRouter API root example https://openrouter.ai/api/v1) and provider model ID.
5. If a provider blocks browser requests (CORS), direct mode may fail. This build intentionally avoids Cloudflare setup; a server proxy would be the next step if required.

IMPORTANT
- This is a local browser prototype. Data is stored in localStorage on this browser/device and does not sync across devices.
- API keys are stored in localStorage in plain text, not encrypted. Use only for personal testing. Do not share this browser profile or a copy containing active keys; remove keys before portfolio sharing.
- JSON backup intentionally REDACTS API key values. Keep the key manager separate; re-enter keys after moving devices.
- Poster paste depends on browser/keyboard clipboard support. File upload is the fallback.
- AI output is a draft. Check all details and never include experience, qualifications, or claims you do not actually have.
- Reminders and suggested follow-ups are in-app only while this page is open. The app does not send emails/WhatsApp automatically and cannot reliably alert when closed. Export .ics to use your phone calendar's reminders.
- Test connection requires internet. Some model IDs/quotas may differ by provider and change over time.
