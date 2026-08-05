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
write("dist/.openai/hosting.json", read(".openai/hosting.json"));

const files = {
  "/": { body: read("index.html").toString("utf8"), type: "text/html; charset=utf-8", binary: false },
  "/index.html": { body: read("index.html").toString("utf8"), type: "text/html; charset=utf-8", binary: false },
  "/styles.css": { body: read("styles.css").toString("utf8"), type: "text/css; charset=utf-8", binary: false },
  "/app.js": { body: read("app.js").toString("utf8"), type: "application/javascript; charset=utf-8", binary: false },
  "/assets/celestial-hero.png": { body: read("assets/celestial-hero.png").toString("base64"), type: "image/png", binary: true },
};

const worker = `
const files = ${JSON.stringify(files)};

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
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
