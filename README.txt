JOBPILOT v0.4 — GEMINI PERSONAL TEST BUILD
===========================================

This version preserves the v0.2 job tracker and adds direct Google Gemini API
calls for personal testing, multiple saved API keys, and improved image paste
handling for Android/Gboard.

FILES
-----
index.html   App layout
style.css    Responsive styling
app.js       Application logic, Gemini connection, local storage
README.txt   This guide

RUN IN ACODE
------------
1. Extract the ZIP into a folder on your phone.
2. Open the folder in Acode.
3. Open index.html and use Acode Preview / browser preview.
4. Open Settings.
5. Enter a Gemini model ID available to your account. Default:
   gemini-2.5-flash-lite
6. Tap "Add key", give the key a label, paste the Google AI Studio key,
   and choose which key is active.
7. Add more keys if needed, then tap "Save AI settings".
8. Optionally tap "Test Gemini connection".
9. Go to Add a job, choose a poster or tap the poster box and paste an image
   from Gboard's clipboard, then tap "Extract with AI".
10. Review the extracted fields carefully before saving.

MULTIPLE API KEYS
-----------------
You can save multiple keys. The selected key is tried first. If a request fails
with an authentication, permission, invalid-request, or rate-limit response,
the app may try the other saved keys. This does not combine quotas and does
not guarantee another key will work; each key is subject to its own Google
account, billing, model access, and usage limits.

GBOARD IMAGE PASTE
------------------
Copy an actual image into Gboard's clipboard. Open Add a job, tap the poster
dropzone so it is focused, then use Gboard's clipboard to paste. Image paste
depends on the Android keyboard/browser exposing clipboard images to web pages.
If the image does not appear, use "Choose image" instead. The app also handles
image paste events delivered at document level where the browser supports them.

IMPORTANT API-KEY SECURITY
--------------------------
This direct-key version is for personal local testing. API keys are saved in
the browser's localStorage, which is not encrypted storage. Anyone who can
inspect the browser profile or the app's JavaScript/runtime may be able to
retrieve keys. Do not publish this build with real keys saved, do not share
screenshots containing keys, and do not commit keys to GitHub or include them
in a portfolio ZIP. Before sharing the project, remove keys from Settings and
use a backend proxy for a public demo. You can revoke a leaked key in Google
AI Studio.

FREE TIER / MODEL
-----------------
The default model is gemini-2.5-flash-lite, but availability and free-tier
limits may change. Check current model support and pricing in Google's official
documentation. A successful text connection test does not guarantee image
requests will fit current quotas.

DATA
----
Job records are stored in this browser's localStorage. Use Export JSON for a
backup. Clearing browser data may erase records and saved API keys.

The deployed Cloudflare Worker is not used by this build; you can leave it
alone for now. Do not paste API keys into the Worker unless you later choose
to use the proxy architecture.

OPENAI-COMPATIBLE ROUTER
------------------------
In Settings, select "OpenAI-compatible router / API". For OpenRouter, set the
base URL to https://openrouter.ai/api/v1 (do not add /chat/completions).
Enter the exact model ID from the provider and add its API key. Other routers
must support the OpenAI-compatible /chat/completions format and image_url input.
Some providers block direct browser requests with CORS; if so, a backend proxy
is required for that provider.
