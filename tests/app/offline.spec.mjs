// Offline: a real service worker on a local server (service workers need a real server).
import { test, expect } from "@playwright/test";
import { songs } from "./helpers.mjs";

test.use({ serviceWorkers: "allow", baseURL: "http://localhost:4173/" });

test("works offline after one visit", async ({ page, context }) => {
  await page.goto("./");
  await expect(page.locator("#count")).toHaveText(`${songs.length} of ${songs.length} songs`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                         // now controlled by the service worker

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#count")).toContainText("offline, showing saved songs");
  await expect(page.locator(".songs li")).toHaveCount(songs.length);
  await page.goto("./#/song/hjerteknuser.cho");               // a song never opened before
  await expect(page.locator("h1")).toHaveText("Hjerteknuser - Kaizers Orchestra");
  await page.click("[data-a='t+']");
  await expect(page.locator("#tv")).toContainText("+1");
  await context.setOffline(false);
});
