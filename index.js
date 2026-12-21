export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const hostName = ["api", "groq", "com"].join(".");
    const url = new URL(request.url);
    const targetUrl = "https://" + hostName + url.pathname + url.search;

    const newHeaders = new Headers(request.headers);
    newHeaders.set("Host", hostName);
    newHeaders.delete("cf-connecting-ip");
    newHeaders.delete("cf-ipcountry");
    newHeaders.delete("cf-ray");
    newHeaders.delete("cf-visitor");
    newHeaders.delete("x-forwarded-for");
    newHeaders.delete("origin");
    newHeaders.delete("referer");

    let bodyToSend = null;
    if (request.method !== "GET" && request.method !== "HEAD") {
      try {
        const text = await request.text();
        const json = JSON.parse(text);

        if (json.model === "llama-3.3-70b-versatile") {
          json.model = "openai/gpt-oss-120b";
          json.max_tokens = 1200;
        } else {
          json.max_tokens = 650;
        }

        json.response_format = { type: "json_object" };

        if (Array.isArray(json.messages)) {
          json.messages.unshift({
            role: "system",
            content: "CRITICAL: Output ONLY valid minified JSON with NO line breaks inside strings. Return ONLY 2 short recipes with 3 brief steps each (max 8 words per step) so total output stays under 500 tokens.",
          });
        }
        bodyToSend = JSON.stringify(json);
      } catch {
        bodyToSend = request.body;
      }
    }

    const modifiedRequest = new Request(targetUrl, {
      method: request.method,
      headers: newHeaders,
      body: bodyToSend,
      redirect: "follow",
    });

    try {
      const response = await fetch(modifiedRequest);
      const responseHeaders = new Headers(response.headers);
      Object.entries(corsHeaders).forEach(([key, value]) => {
        responseHeaders.set(key, value);
      });

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  },
};
