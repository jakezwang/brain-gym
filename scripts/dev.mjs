import http from "node:http";
import { discovery, renderTrainingEntry } from "../server/discovery.js";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { resolve, extname } from "node:path";
import { api } from "../server/api.js";
mkdirSync(".runtime", { recursive: true });
const db = new DatabaseSync(".runtime/brain.sqlite");
for (const file of ["0000_training.sql", "0001_public_counts.sql", "0002_measured_lessons.sql", "0003_guest_feedback.sql"]) db.exec(readFileSync("drizzle/" + file, "utf8"));
if (!db.prepare("PRAGMA table_info(guest_feedback)").all().some((column) => column.name === "first_case_note")) {
  db.exec(readFileSync("drizzle/0004_first_case_note.sql", "utf8"));
}
if (!db.prepare("PRAGMA table_info(guest_feedback)").all().some((column) => column.name === "review_context")) {
  db.exec(readFileSync("drizzle/0005_pair_review.sql", "utf8"));
}
const DB = {
  prepare(query) {
    return {
      bind(...args) {
        const s = db.prepare(query);
        return {
          first: () => s.get(...args),
          all: () => ({ results: s.all(...args) }),
          run: () => ({ meta: s.run(...args) }),
        };
      },
    };
  },
};
const port = Number(process.argv[process.argv.indexOf("--port") + 1]) || 3000;
const mime = {
  ".svg": "image/svg+xml",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
};
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://" + req.headers.host);
      if (url.pathname.startsWith("/api/")) {
        let data = "";
        for await (const chunk of req) data += chunk;
        const headers = new Headers(req.headers);
        headers.delete("oai-authenticated-user-id");
        if (process.argv.includes("--demo-account")) headers.set("oai-authenticated-user-id", "local-preview");
        if (headers.get("Origin")) headers.set("Origin", url.origin);
        const out = await api(
          new Request(url, { method: req.method, headers, body: req.method === "GET" ? undefined : data }),
          { DB },
        );
        res.writeHead(out.status, Object.fromEntries(out.headers));
        res.end(await out.text());
        return;
      }
      const publicPage = discovery(url);
      if (publicPage) {
        res.writeHead(publicPage.status, Object.fromEntries(publicPage.headers));
        res.end(await publicPage.text());
        return;
      }
      if (url.pathname === "/contribute.md") {
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(readFileSync("CONTRIBUTING.md"));
        return;
      }
      if (url.pathname === "/brain-gym-source.zip") {
        res.writeHead(200, { "Content-Type": "application/zip" });
        res.end(readFileSync("dist/brain-gym-source.zip"));
        return;
      }
      const path = resolve("public", "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      if (!path.startsWith(resolve("public") + "/")) {
        res.writeHead(403).end();
        return;
      }
      const bytes = readFileSync(path);
      res.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream" });
      res.end(url.pathname === "/" && url.searchParams.has("case") ? renderTrainingEntry(bytes.toString("utf8"), url) : bytes);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(
    port,
    process.argv.includes("--host") && !process.argv.includes("--demo-account") ? "0.0.0.0" : "127.0.0.1",
    () => console.log("Brain Gym running on port " + port),
  );
