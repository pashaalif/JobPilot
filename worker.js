/**
 * JobPilot v0.2 — OpenAI-compatible vision extraction proxy
 *
 * Deploy as a Cloudflare Worker.
 * Configure secrets/vars:
 *   AI_BASE_URL = https://api.your-provider.example/v1
 *   AI_API_KEY  = (secret)
 *   AI_MODEL    = vision-capable model ID
 *
 * Endpoint: POST /extract
 * Never put provider API keys in the browser.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

function getImageMime(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,/.exec(dataUrl || "");
  return match ? match[1] : null;
}

function stripDataUrl(dataUrl) {
  return String(dataUrl).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname !== "/extract") return json({ error: "Not found. Use POST /extract." }, 404);
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

    if (!env.AI_BASE_URL || !env.AI_API_KEY || !env.AI_MODEL) {
      return json({ error: "Server AI configuration is incomplete. Set AI_BASE_URL, AI_API_KEY, and AI_MODEL." }, 500);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400);
    }

    const image = body && body.image;
    const mime = getImageMime(image);
    if (!mime || !/^image\/(jpeg|jpg|png|webp|gif)$/i.test(mime)) {
      return json({ error: "Provide an image data URL using JPEG, PNG, WEBP, or GIF." }, 400);
    }
    if (String(image).length > 12_000_000) {
      return json({ error: "Image is too large. Please use a smaller image (maximum approximately 8 MB)." }, 413);
    }

    const instructions = `You are JobPilot, a careful job-poster extraction assistant.
Read the supplied image and extract only information that is visible or strongly supported.
Do not invent missing values. Use an empty string for unknown single-value fields.
Return ONLY a valid JSON object with exactly these keys:
{
  "company": string,
  "role": string,
  "location": string,
  "email": string,
  "whatsapp": string,
  "deadline": string,
  "source": "Job poster",
  "description": string,
  "requirements": string[],
  "applicationInstructions": string[],
  "nextAction": string,
  "notes": string,
  "missingFields": string[]
}
Rules:
- Use the language of the poster where possible; preserve names, email addresses, phone numbers and job titles exactly.
- Use ISO date YYYY-MM-DD for deadline only when the date is unambiguous and year can be inferred confidently. Otherwise leave deadline empty and mention the ambiguity in notes.
- Do not confuse a phone number with WhatsApp unless the poster identifies it as WhatsApp or gives a clear WhatsApp contact instruction. If only a phone number is visible, put it in notes and leave whatsapp empty.
- Do not invent a company, salary, benefits, email, phone number, deadline, or requirement.
- Put all visible job description text that matters in description, summarize requirements as an array, and application steps/document instructions in applicationInstructions.
- Add uncertain, unreadable, cut-off, or ambiguous fields to missingFields and explain the issue in notes.
- If the image is not a job vacancy poster, set fields to empty values and explain this in notes.
- Keep the output valid JSON, without Markdown fences.`;

    const apiUrl = env.AI_BASE_URL.replace(/\/+$/, "") + "/chat/completions";
    let providerResponse;
    try {
      providerResponse = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.AI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: env.AI_MODEL,
          temperature: 0.1,
          max_tokens: 1800,
          messages: [
            { role: "system", content: instructions },
            {
              role: "user",
              content: [
                { type: "text", text: "Extract the job vacancy information from this poster." },
                {
                  type: "image_url",
                  image_url: { url: image }
                }
              ]
            }
          ]
        })
      });
    } catch (error) {
      return json({ error: "Could not reach the configured AI provider. Check the base URL and provider availability." }, 502);
    }

    const providerBody = await providerResponse.json().catch(() => ({}));
    if (!providerResponse.ok) {
      const providerMessage = providerBody?.error?.message || providerBody?.message || `Provider returned HTTP ${providerResponse.status}.`;
      return json({ error: `AI provider error: ${String(providerMessage).slice(0, 500)}` }, 502);
    }

    const content = providerBody?.choices?.[0]?.message?.content;
    const textContent = Array.isArray(content)
      ? content.map(part => part?.text || "").join("\n")
      : content;

    if (!textContent) return json({ error: "The AI provider returned no text. Check model vision and chat-completions support." }, 502);

    try {
      const cleaned = String(textContent).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start < 0 || end <= start) throw new Error("No JSON object found");
      const data = JSON.parse(cleaned.slice(start, end + 1));
      const safeData = {
        company: typeof data.company === "string" ? data.company : "",
        role: typeof data.role === "string" ? data.role : "",
        location: typeof data.location === "string" ? data.location : "",
        email: typeof data.email === "string" ? data.email : "",
        whatsapp: typeof data.whatsapp === "string" ? data.whatsapp : "",
        deadline: typeof data.deadline === "string" ? data.deadline : "",
        source: "Job poster",
        description: typeof data.description === "string" ? data.description : "",
        requirements: Array.isArray(data.requirements) ? data.requirements.filter(x => typeof x === "string").slice(0, 50) : [],
        applicationInstructions: Array.isArray(data.applicationInstructions) ? data.applicationInstructions.filter(x => typeof x === "string").slice(0, 50) : [],
        nextAction: typeof data.nextAction === "string" ? data.nextAction : "Review extracted details and prepare application",
        notes: typeof data.notes === "string" ? data.notes : "",
        missingFields: Array.isArray(data.missingFields) ? data.missingFields.filter(x => typeof x === "string").slice(0, 30) : []
      };
      return json({ data: safeData });
    } catch {
      return json({ error: "The AI response could not be parsed as JSON. Try again or use a different vision-capable model." }, 502);
    }
  }
};
