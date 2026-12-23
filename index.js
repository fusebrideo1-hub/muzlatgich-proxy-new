function repairTruncatedJson(raw) {
  let s = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const start = s.indexOf("{");
  if (start === -1) return raw;
  s = s.slice(start);

  try {
    JSON.parse(s);
    return s;
  } catch {}

  let inStr = false;
  let esc = false;
  const stack = [];
  let lastValidEnd = -1;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === "\\" && inStr) {
      esc = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;

    if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "}" : "]");
    } else if (ch === "}" || ch === "]") {
      if (stack.length && stack[stack.length - 1] === ch) {
        stack.pop();
        if (stack.length === 2 && ch === "}") {
          lastValidEnd = i;
        }
      }
    }
  }

  if (lastValidEnd !== -1) {
    return s.slice(0, lastValidEnd + 1) + "]}";
  }

  if (inStr) s += '"';
  s = s.replace(/,\s*$/, "");
  while (stack.length) {
    s += stack.pop();
  }
  return s;
}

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
          json.model = "openai/gpt-oss-20b";
          json.max_tokens = 2500;
          json.reasoning_effort = "low";
        } else {
          json.max_tokens = 450;
        }

        if (Array.isArray(json.messages)) {
          json.messages.unshift({
            role: "system",
            content:
              "CRITICAL: Output ONLY valid minified JSON with NO markdown fences. Return 2 short recipes with 3 brief steps each (max 6 words per step).",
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

      if (response.ok) {
        try {
          const data = await response.json();
          const content = data?.choices?.[0]?.message?.content;
          if (typeof content === "string") {
            data.choices[0].message.content = repairTruncatedJson(content);
          }
          return new Response(JSON.stringify(data), {
            status: response.status,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        } catch {}
      }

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
