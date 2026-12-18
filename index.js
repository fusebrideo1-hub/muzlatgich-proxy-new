export default {
  async fetch(request) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    const targetUrl = "https://groq.com" + url.pathname + url.search;

    const cleanHeaders = new Headers();
    cleanHeaders.set("Content-Type", request.headers.get("Content-Type") || "application/json");
    if (request.headers.get("Authorization")) {
      cleanHeaders.set("Authorization", request.headers.get("Authorization"));
    }
    cleanHeaders.set("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36");

    const response = await fetch(targetUrl, {
      method: request.method,
      headers: cleanHeaders,
      body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
    });

    const newResponse = new Response(response.body, response);
    Object.entries(corsHeaders).forEach(([key, value]) => {
      newResponse.headers.set(key, value);
    });

    return newResponse;
  },
};
