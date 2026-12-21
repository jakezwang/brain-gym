import {
  readFileSync as read,
  writeFileSync as write,
  readdirSync as files,
  mkdirSync as mkdir,
  copyFileSync as copy,
  existsSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
mkdir("dist/server", { recursive: true });
mkdir("dist/.openai", { recursive: true });
mkdir("dist/drizzle", { recursive: true });
const manifest = existsSync(".openai/hosting.json") ? ".openai/hosting.json" : ".openai/hosting.example.json";
copy(manifest, "dist/.openai/hosting.json");
for (const file of files("drizzle")) copy("drizzle/" + file, "dist/drizzle/" + file);
const include = [
  "README.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "package.json",
  ".gitignore",
  ".openai/hosting.example.json",
  ...["public", "server", "scripts", "drizzle"].flatMap((dir) => files(dir).map((f) => dir + "/" + f)),
];
const zip = spawnSync(
  "python3",
  [
    "-c",
    'import sys,zipfile\nfrom pathlib import Path\nwith zipfile.ZipFile("dist/brain-gym-source.zip","w",compression=zipfile.ZIP_DEFLATED) as z:\n for p in sys.argv[1:]:\n  i=zipfile.ZipInfo("brain-gym/"+p,(2026,12,3,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,Path(p).read_bytes())',
    ...include,
  ],
  { stdio: "inherit" },
);
if (zip.status !== 0) throw Error("Unable to package source");
const assets = {};
const types = {
  html: "text/html; charset=utf-8",
  js: "application/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  webp: "image/webp",
  jpg: "image/jpeg",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
};
function add(path, type, file) {
  assets[path] = [type, read(file).toString("base64")];
}
for (const f of files("public")) add(f === "index.html" ? "/" : "/" + f, types[f.split(".").pop()], "public/" + f);
add("/brain-gym-source.zip", "application/zip", "dist/brain-gym-source.zip");
add("/contribute.md", "text/plain; charset=utf-8", "CONTRIBUTING.md");
const inline = (name) =>
  read(name, "utf8")
    .replace(/^import .+;$/gm, "")
    .replace(/^export /gm, "");
const moduleText = [
  inline("public/cases.js"),
  "const {cleanAttempt}=(()=>{" + inline("public/attempt.js") + ";return {cleanAttempt};})();",
  inline("server/api.js"),
  inline("server/discovery.js"),
  inline("server/metrics.js"),
  "const assets=" + JSON.stringify(assets) + ";",
  `export default {async fetch(request,env,ctx){
 const url=new URL(request.url);
 if(url.pathname.startsWith('/api/'))return api(request,env);
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
 if(request.method==='GET' && ctx?.waitUntil && env.DB)ctx.waitUntil(countPublicRequest(request,env.DB).catch(()=>{}));
 const page=discovery(url);if(page)return page;
 const asset=assets[url.pathname];if(!asset)return new Response('页面不存在',{status:404});
 const bytes=Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0));
 const headers={'Content-Type':asset[0],'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300','Referrer-Policy':'strict-origin-when-cross-origin'};
 if(url.pathname.endsWith('.zip'))headers['Content-Disposition']='attachment; filename="brain-gym-source.zip"';
 if(request.method==='HEAD')return new Response(null,{headers});
 const body=url.pathname==='/' && url.searchParams.has('case') ? renderTrainingEntry(new TextDecoder().decode(bytes),url) : bytes;
 return new Response(body,{headers});
}};`,
].join("\n");
write("dist/server/index.js", moduleText);
console.log("Built Worker, public case pages, RSS and MIT source archive.");
