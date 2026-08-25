const fs = require("fs");
const http = require("http");
const path = require("path");

const root = process.cwd();
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";
const openAiApiKey = process.env.OPENAI_API_KEY;
const openAiModel = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const kimiApiKey = process.env.KIMI_API_KEY || process.env.MOONSHOT_API_KEY;
const kimiModel = process.env.KIMI_MODEL || "kimi-k2.6";
const kimiBaseUrl = process.env.KIMI_BASE_URL || "https://api.moonshot.cn/v1";

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 100000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function handleTarot(req, res) {
  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  if (!openAiApiKey && !kimiApiKey) {
    sendJson(res, 503, { error: "OPENAI_API_KEY or KIMI_API_KEY is not configured" });
    return;
  }

  const payload = JSON.parse(await readBody(req));
  const prompt = buildTarotPrompt(payload);
  const reading = kimiApiKey ? await callKimiTarot(prompt) : await callOpenAiTarot(prompt);
  sendJson(res, 200, { reading });
}

function buildTarotPrompt(payload) {
  const cardText = payload.spread
    .map((card) => `${card.role}：${card.name}${card.direction}，关键词：${card.keyword}`)
    .join("\n");
  return `
你是“心向日签”的塔罗解读师。用户已经完成三牌抽取，请像真正会读牌的人一样，根据问题和牌阵自由解读。

用户问题：${payload.question || "我现在最需要看见什么？"}

三牌阵：
${cardText}

要求：
1. 直接回答用户的问题，不能只说“有可能”“看情况”。
2. 必须综合三张牌，不要逐张重复解释。
3. 可以保留塔罗的神秘感，但语言要自然、具体、像真人咨询。
4. 如果牌面偏否定，要温和但明确；如果偏肯定，也要讲清需要什么条件。
5. 最后给一个用户今天或接下来一周能做的具体行动。
6. 不要出现“说人话”“作为AI”“仅供娱乐”等生硬措辞。
7. 180到260字，中文输出，分成2到3段。
`.trim();
}

async function callOpenAiTarot(prompt) {
  const aiResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${openAiApiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: openAiModel,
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
  if (!aiResponse.ok) {
    const errorText = await aiResponse.text();
    throw new Error(`OpenAI tarot request failed: ${errorText.slice(0, 200)}`);
  }
  const data = await aiResponse.json();
  return data.output_text || "";
}

async function callKimiTarot(prompt) {
  const requestBody = JSON.stringify({
    model: kimiModel,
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
    temperature: 0.6,
    max_completion_tokens: 600,
    thinking: { type: "disabled" },
  });
  const requestOptions = {
    method: "POST",
    headers: {
      authorization: `Bearer ${kimiApiKey}`,
      "content-type": "application/json",
    },
    body: requestBody,
  };
  const fallbackBaseUrl = kimiBaseUrl.includes("moonshot.cn") ? "https://api.moonshot.ai/v1" : "https://api.moonshot.cn/v1";
  let aiResponse = await fetch(`${kimiBaseUrl}/chat/completions`, requestOptions);
  if (aiResponse.status === 401 && !process.env.KIMI_BASE_URL) {
    aiResponse = await fetch(`${fallbackBaseUrl}/chat/completions`, requestOptions);
  }

  if (!aiResponse.ok) {
    const errorText = await aiResponse.text();
    throw new Error(`Kimi tarot request failed: ${errorText.slice(0, 200)}`);
  }
  const data = await aiResponse.json();
  return data.choices?.[0]?.message?.content || "";
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const safePath = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(root, safePath === "/" ? "index.html" : safePath);
  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  const target = fs.existsSync(filePath) && fs.statSync(filePath).isFile() ? filePath : path.join(root, "index.html");
  const ext = path.extname(target);
  res.writeHead(200, { "content-type": mimeTypes[ext] || "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/tarot-reading")) {
    handleTarot(req, res).catch((error) => sendJson(res, 500, { error: error.message, detail: error.cause?.message || "" }));
    return;
  }
  serveStatic(req, res);
});

server.listen(port, host, () => {
  console.log(`Xinxiang dev server running at http://${host}:${port}`);
});
