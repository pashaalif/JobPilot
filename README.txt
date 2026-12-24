JOBPILOT v0.2 — AI POSTER SCANNER
=================================

Mobile-first job application tracker designed for Acode on Android.

WHAT'S NEW IN V0.2
------------------
- Choose a poster image from your phone
- Drag/drop an image in supported browsers
- Paste an image after copying it and focusing the poster dropzone
- Preview and remove the selected image
- Send the image to a configurable AI extraction endpoint
- Fill editable job fields from the AI response
- Review notes and missing fields before saving
- Added requirements and application-instructions fields
- Configurable endpoint URL stored locally (API keys are NOT stored in the browser)

FILES
-----
index.html        App structure and screens
style.css         Responsive styling
app.js            App logic, image selection, extraction client and local storage
worker.js         Example OpenAI-compatible vision API proxy for Cloudflare Workers
README.txt        Setup and security notes

RUN THE FRONTEND IN ACODE
-------------------------
1. Extract JobPilot_v0.2.zip into a folder on your phone.
2. Open that folder in Acode.
3. Open index.html and launch Preview.
4. Go to Add a job and choose a poster image.
5. The image preview works immediately. AI extraction needs a deployed endpoint.

IMPORTANT: THE FRONTEND ALONE DOES NOT SAFELY CALL YOUR AI PROVIDER
------------------------------------------------------------------
Do not put your API key into app.js or index.html. A static frontend cannot keep API
keys secret. The included worker.js is a starter backend proxy for Cloudflare Workers.
Deploy it, configure secrets on the server, then paste the deployed endpoint URL into
JobPilot > Settings > AI extraction endpoint.

CLOUDFLARE WORKER SETUP (HIGH LEVEL)
------------------------------------
1. Create a Cloudflare Worker using worker.js.
2. Set these Worker environment variables/secrets:
   AI_BASE_URL = the provider's OpenAI-compatible base URL, e.g. https://api.provider.tld/v1
   AI_API_KEY  = your private API key (use a Worker secret)
   AI_MODEL    = a vision-capable model identifier supported by your provider
4. Deploy the Worker. The endpoint path is /extract.
5. Paste the full HTTPS Worker URL ending in /extract into JobPilot Settings.
6. Use a vision-capable model; a text-only model cannot inspect images.

Provider compatibility:
- Worker calls POST {AI_BASE_URL}/chat/completions.
- It sends the image as a data URL in a multimodal message.
- Providers may differ in image input, token limits and response formats.
- Use only providers/models that accept image input through the OpenAI-compatible
  Chat Completions format.
- Configure AI_BASE_URL without a trailing slash if possible.

IMAGE PRIVACY
-------------
When you tap Extract with AI, the selected poster image is sent to the configured
endpoint and onward to your AI provider. Do not upload images containing unrelated
personal or sensitive information. Read your provider's data policies.

STORAGE
-------
Job records are stored in browser localStorage. Storage may depend on the preview origin.
Export your data regularly. This is not cloud synchronization.

V0.2 SCOPE
----------
- All v0.1 tracker features
- Image selection, preview, removal, and paste/drop support
- AI poster extraction via a configurable secure endpoint
- Editable extracted fields
- Requirements and application instructions fields
- JSON export

NOT INCLUDED YET
----------------
- Built-in API-key entry in the frontend
- Cloud sync / multi-device accounts
- Direct WhatsApp sending
- Calendar integration
- Background notifications
