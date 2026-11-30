// Shared helpers for the app tests.
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const [OWNER, REPO] = (process.env.GITHUB_REPOSITORY || "tiralonghipol/songbook").split("/");
// The tests open the real GitHub Pages address; requests to it are answered from _site/,
// so the app behaves exactly as when published (e.g. it finds its repo for the GitHub links).
export const SITE = `https://${OWNER}.github.io/${REPO}/`;
export { OWNER, REPO };
const ROOT = "_site";
const TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".cho": "text/plain" };

export const songs = JSON.parse(readFileSync(join(ROOT, "songs", "index.json"), "utf8"));
export const meta = (text, key) => (text.match(new RegExp(`^\\{\\s*${key}\\s*:\\s*(.*?)\\s*\\}\\s*$`, "m")) || [])[1] || "";

export async function serveSite(context) {
  await context.route(`${SITE}**`, route => {
    let path = new URL(route.request().url()).pathname.slice(REPO.length + 1) || "/";
    if (path === "/") path = "/index.html";
    const file = join(ROOT, decodeURIComponent(path));
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "not found" });
    route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] || "application/octet-stream" });
  });
}

// Fails the test if the page throws
export function watchErrors(page) {
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  return errors;
}
