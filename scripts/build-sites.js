const fs = require("fs");
const path = require("path");

const root = process.cwd();
const dist = path.join(root, "dist");
const serverDir = path.join(dist, "server");

function read(file) {
  return fs.readFileSync(path.join(root, file));
}

function write(file, content) {
  const fullPath = path.join(root, file);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content);
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(serverDir, { recursive: true });

write("dist/index.html", read("index.html"));
write("dist/styles.css", read("styles.css"));
write("dist/app.js", read("app.js"));
write("dist/assets/celestial-hero.png", read("assets/celestial-hero.png"));
for (const file of fs.readdirSync(path.join(root, "assets/tarot"))) {
  write(`dist/assets/tarot/${file}`, read(`assets/tarot/${file}`));
}
write("dist/.openai/hosting.json", read(".openai/hosting.json"));

const files = {
  "/": { body: read("index.html").toString("utf8"), type: "text/html; charset=utf-8", binary: false },
  "/index.html": { body: read("index.html").toString("utf8"), type: "text/html; charset=utf-8", binary: false },
  "/styles.css": { body: read("styles.css").toString("utf8"), type: "text/css; charset=utf-8", binary: false },
  "/app.js": { body: read("app.js").toString("utf8"), type: "application/javascript; charset=utf-8", binary: false },
  "/assets/celestial-hero.png": { body: read("assets/celestial-hero.png").toString("base64"), type: "image/png", binary: true },
};

for (const file of fs.readdirSync(path.join(root, "assets/tarot"))) {
  files[`/assets/tarot/${file}`] = { body: read(`assets/tarot/${file}`).toString("base64"), type: "image/jpeg", binary: true };
}

const worker = `
const files = ${JSON.stringify(files)};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });
}

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/tarot-reading") {
      if (request.method === "OPTIONS") return jsonResponse({ ok: true });
      if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
      const openAiApiKey = env.OPENAI_API_KEY;
      const kimiApiKey = env.KIMI_API_KEY || env.MOONSHOT_API_KEY;
      if (!openAiApiKey && !kimiApiKey) return jsonResponse({ error: "OPENAI_API_KEY or KIMI_API_KEY is not configured" }, 503);

      const payload = await request.json().catch(() => null);
      if (!payload || !Array.isArray(payload.spread)) return jsonResponse({ error: "Invalid tarot payload" }, 400);

      const cardText = payload.spread
        .map((card) => \`\${card.role}：\${card.name}\${card.direction}，关键词：\${card.keyword}\`)
        .join("\\n");
      const prompt = \`
你是“灵犀命盘”的塔罗解读师。用户已经完成三牌抽取，请像真正会读牌的人一样，根据问题和牌阵自由解读。

用户问题：\${payload.question || "我现在最需要看见什么？"}

三牌阵：
\${cardText}

要求：
1. 直接回答用户的问题，不能只说“有可能”“看情况”。
2. 必须综合三张牌，不要逐张重复解释。
3. 可以保留塔罗的神秘感，但语言要自然、具体、像真人咨询。
4. 如果牌面偏否定，要温和但明确；如果偏肯定，也要讲清需要什么条件。
5. 最后给一个用户今天或接下来一周能做的具体行动。
6. 不要出现“说人话”“作为AI”“仅供娱乐”等生硬措辞。
7. 180到260字，中文输出，分成2到3段。
\`.trim();

      let reading = "";
      if (openAiApiKey) {
        const aiResponse = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            authorization: \`Bearer \${openAiApiKey}\`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: env.OPENAI_MODEL || "gpt-4.1-mini",
            input: [
              {
                role: "system",
                content: "你是一位中文表达自然、判断直接、擅长综合牌阵的塔罗解读师。你会认真根据用户问题与三张牌给出具体解读。",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            temperature: 0.9,
            max_output_tokens: 600,
          }),
        });
        if (!aiResponse.ok) return jsonResponse({ error: "AI tarot request failed" }, 502);
        const data = await aiResponse.json();
        reading = data.output_text || "";
      } else {
        const primaryBaseUrl = env.KIMI_BASE_URL || "https://api.moonshot.cn/v1";
        const fallbackBaseUrl = primaryBaseUrl.includes("moonshot.cn") ? "https://api.moonshot.ai/v1" : "https://api.moonshot.cn/v1";
        const requestBody = JSON.stringify({
          model: env.KIMI_MODEL || "kimi-k2.6",
          messages: [
            {
              role: "system",
              content: "你是一位中文表达自然、判断直接、擅长综合牌阵的塔罗解读师。你会认真根据用户问题与三张牌给出具体解读。",
            },
            {
              role: "user",
              content: prompt,
            },
          ],
          temperature: 0.9,
          max_completion_tokens: 600,
          thinking: { type: "disabled" },
        });
        const requestOptions = {
          method: "POST",
          headers: {
            authorization: \`Bearer \${kimiApiKey}\`,
            "content-type": "application/json",
          },
          body: requestBody,
        };
        let aiResponse = await fetch(\`\${primaryBaseUrl}/chat/completions\`, requestOptions);
        if (aiResponse.status === 401 && !env.KIMI_BASE_URL) {
          aiResponse = await fetch(\`\${fallbackBaseUrl}/chat/completions\`, requestOptions);
        }
        if (!aiResponse.ok) return jsonResponse({ error: "AI tarot request failed" }, 502);
        const data = await aiResponse.json();
        reading = data.choices?.[0]?.message?.content || "";
      }

      return jsonResponse({ reading });
    }

    const file = files[url.pathname] || files["/"];
    const body = file.binary ? decodeBase64(file.body) : file.body;
    return new Response(body, {
      headers: {
        "content-type": file.type,
        "cache-control": file.binary ? "public, max-age=31536000, immutable" : "public, max-age=60",
      },
    });
  },
};
`;

write("dist/server/index.js", worker.trimStart());
