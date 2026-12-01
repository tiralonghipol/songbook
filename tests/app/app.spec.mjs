// End-to-end tests of the songbook app, in Chrome at phone size, against the built site.
import { test, expect } from "@playwright/test";
import { SITE, serveSite, songs, meta, watchErrors } from "./helpers.mjs";

const CHORD = /^(N\.?C\.?|[A-G][#b]?(?:maj|min|sus|dim|aug|add|m|M|°|\+|\d|\(|\)|#|b|\/|[A-G])*\*?)$/;
const title = s => meta(s.text, "title") || s.file;
const collator = new Intl.Collator(["nb", "en"], { sensitivity: "base", numeric: true });
const rowTitles = page => page.locator(".songs li .t").allInnerTexts();

let errors;
test.beforeEach(async ({ page, context }) => {
  await serveSite(context);
  errors = watchErrors(page);
});
test.afterEach(() => expect(errors, "no JavaScript errors").toEqual([]));

test.describe("song list", () => {
  test("shows every song", async ({ page }) => {
    await page.goto(SITE);
    await expect(page.locator("#count")).toHaveText(`${songs.length} of ${songs.length} songs`);
    await expect(page.locator(".songs li")).toHaveCount(songs.length);
  });

  test("searches lyrics", async ({ page }) => {
    await page.goto(SITE);
    await page.fill("#q", "lights will guide you home");
    await expect(page.locator(".songs li .t")).toHaveText(["Fix You"]);
  });

  test("sorts by each column, both ways", async ({ page }) => {
    await page.goto(SITE);
    const byTitle = songs.map(title).sort(collator.compare);
    await expect(page.locator("[data-sort=title]")).toHaveClass(/on/);
    expect((await rowTitles(page))[0]).toBe(byTitle[0]);
    await page.click("[data-sort=title]");                      // reverse
    expect((await rowTitles(page))[0]).toBe(byTitle.at(-1));
    await page.click("[data-sort=added]");                      // newest first
    const newest = Math.max(...songs.map(s => Date.parse(s.added)));
    const newestTitles = songs.filter(s => Date.parse(s.added) === newest).map(title).sort(collator.compare);
    expect((await rowTitles(page))[0]).toBe(newestTitles[0]);
    await page.reload();                                        // the choice is remembered
    await expect(page.locator("[data-sort=added]")).toHaveText(/▼/);
  });

  test("filters by tag", async ({ page }) => {
    await page.goto(SITE);
    await page.click(".tag[data-t=norwegian]");
    const norwegian = songs.filter(s => /\{tags:[^}]*norwegian/.test(s.text)).length;
    await expect(page.locator(".songs li")).toHaveCount(norwegian);
    for (const lang of await page.locator(".songs .l").allInnerTexts()) expect(lang).toBe("NO");
    await expect(page.locator(".tag[data-t=norwegian]")).toHaveText("🇳🇴");      // languages show as flags
    await expect(page.locator(".tag[data-t=norwegian]")).toHaveAttribute("aria-pressed", "true");
  });

  test("every song shows its language", async ({ page }) => {
    await page.goto(SITE);
    const codes = await page.locator(".songs .l").allInnerTexts();
    expect(codes).toHaveLength(songs.length);
    for (const code of codes) expect(["EN", "NO", "IT", "ES", "FR"]).toContain(code);
  });

  test("artists view: expandable artists, without leaving the list", async ({ page }) => {
    await page.goto(SITE);
    await page.click("[data-mode=artists]");
    const artists = new Set(songs.map(s => meta(s.text, "artist")));
    await expect(page.locator(".arow")).toHaveCount(artists.size);
    await expect(page.locator("#count")).toHaveText(`${artists.size} artists · ${songs.length} of ${songs.length} songs`);
    await expect(page.locator(".sub")).toHaveCount(0);           // all closed to start

    // expand one artist: its songs appear right below, A→Z
    const sum41 = songs.filter(s => meta(s.text, "artist") === "Sum 41").map(title).sort(collator.compare);
    const row = page.locator(".arow", { hasText: "Sum 41" });
    await row.click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".sub .t")).toHaveText(sum41);
    await expect(page).toHaveURL(SITE);                          // still on the list

    // sort artists by number of songs (most first)
    await page.click("[data-sort=count]");
    const most = Math.max(...[...artists].map(a => songs.filter(s => meta(s.text, "artist") === a).length));
    await expect(page.locator(".arow .n").first()).toHaveText(String(most));

    // open a song and come back: still in artists view, still expanded
    await page.locator(".sub a").first().click();
    await expect(page.locator("h1")).toContainText("Sum 41");
    await page.goBack();
    await expect(page.locator("[data-mode=artists]")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".arow", { hasText: "Sum 41" })).toHaveAttribute("aria-expanded", "true");

    // searching opens every matching artist
    await page.fill("#q", "lights will guide you home");
    await expect(page.locator(".arow")).toHaveCount(1);
    await expect(page.locator(".sub .t")).toHaveText(["Fix You"]);

    // collapse again, and back to the songs view
    await page.fill("#q", "");
    await page.locator(".arow", { hasText: "Sum 41" }).click();
    await expect(page.locator(".sub")).toHaveCount(0);
    await page.click("[data-mode=songs]");
    await expect(page.locator(".songs li")).toHaveCount(songs.length);
  });

  test("Request links open the GitHub issue form", async ({ page }) => {
    await page.goto(SITE);
    await expect(page.locator('a[title="Request a song"]')).toHaveAttribute("href", /issues\/new\?template=song-request\.yml/);
    await page.fill("#q", "zzz no such song");
    await expect(page.locator("a.req")).toHaveAttribute("href", /song=zzz\+no\+such\+song/);
  });
});

test.describe("song page", () => {
  test("header, key and capo", async ({ page }) => {
    await page.goto(`${SITE}#/song/fix-you.cho`);
    await expect(page.locator("h1")).toHaveText("Fix You - Coldplay");
    await expect(page.locator(".meta")).toHaveText("Key C");
    const firstChord = page.locator(".sheet .c").filter({ hasText: /\S/ }).first();
    await expect(firstChord).toHaveText("C");
    await page.click("[data-a='t+']");                          // key up: chords move
    await expect(page.locator(".meta")).toHaveText("Key Db");
    await expect(firstChord).toHaveText("Db");
    await page.click("[data-a='t-']");
    await page.click("[data-a='c+']");                          // capo: same key, other shapes
    await expect(page.locator(".meta")).toHaveText("Key C · Capo 1 (play B shapes)");
    await expect(firstChord).toHaveText("B");
    await page.reload();                                        // remembered per song
    await expect(page.locator(".meta")).toContainText("Capo 1");
  });

  test("only real chords are transposed", async ({ page }) => {
    for (const s of songs.slice(0, 12)) {
      await page.goto(`${SITE}#/song/${encodeURIComponent(s.file)}`);
      await page.click("[data-a='t+']"); await page.click("[data-a='t+']");
      for (const c of await page.locator(".sheet .c").allInnerTexts())
        if (c.trim()) expect(c.trim(), `${s.file}: "${c}"`).toMatch(CHORD);
    }
  });

  test("chorus links jump back to the chorus", async ({ page }) => {
    await page.goto(`${SITE}#/song/fix-you.cho`);
    const chip = page.locator(".ref").last();
    await expect(chip).toContainText("Chorus");
    const target = page.locator(`#${await chip.getAttribute("data-ref")}`);
    await chip.click();
    await expect(target).toHaveClass(/flash/);
    await expect(target).toBeInViewport();
  });

  test("♫ cycles four views, remembered for every song", async ({ page }) => {
    await page.goto(`${SITE}#/song/fix-you.cho`);
    const btn = page.locator("#lyr");
    const chorusSections = () => page.locator(".section.chorus:visible").count();
    const chordsVisible = () => page.locator(".sheet .c").filter({ hasText: /\S/ }).first().isVisible();
    await expect(page.locator(".ref").first()).toBeVisible();
    const chips = await page.locator(".ref:visible").count();
    expect(chips).toBeGreaterThan(0);
    const wrapped = await chorusSections();

    // 0: chords + lyrics, repeats as links
    await expect(btn).toHaveAttribute("data-view", "0");
    expect(await chordsVisible()).toBe(true);

    // 1: full chords + lyrics: repeats written out, chords still there
    await btn.click();
    await expect(btn).toHaveAttribute("data-view", "1");
    await expect(page.locator(".ref")).toHaveCount(0);
    expect(await chorusSections()).toBeGreaterThan(wrapped);
    expect(await chordsVisible()).toBe(true);
    await expect(page.locator(".toolbar .grp.chords").first()).toBeVisible();
    expect(await page.locator("[id^=sec-]").evaluateAll(els => new Set(els.map(e => e.id)).size === els.length)).toBe(true);

    // 2: lyrics only, repeats as links
    await btn.click();
    await expect(btn).toHaveAttribute("data-view", "2");
    await expect(page.locator(".ref:visible")).toHaveCount(chips);
    expect(await chordsVisible()).toBe(false);
    await expect(page.locator(".chordrow").first()).toBeHidden();
    await expect(page.locator(".toolbar .grp.chords").first()).toBeHidden();

    // 3: full lyrics
    await btn.click();
    await expect(btn).toHaveAttribute("data-view", "3");
    await expect(page.locator(".ref")).toHaveCount(0);
    expect(await chorusSections()).toBeGreaterThan(wrapped);
    expect(await chordsVisible()).toBe(false);

    // the choice carries over to the next song, through the song list, and after a reload
    await page.goto(SITE);
    await page.locator(".songs a", { hasText: "Country Roads" }).click();
    await expect(page.locator("#lyr")).toHaveAttribute("data-view", "3");
    await page.reload();
    await expect(page.locator("#lyr")).toHaveAttribute("data-view", "3");

    await page.locator("#lyr").click();                          // and round to chords + lyrics
    await expect(page.locator("#lyr")).toHaveAttribute("data-view", "0");
    expect(await chordsVisible()).toBe(true);
  });

  test("share opens the phone's share sheet with a link to the song", async ({ page }) => {
    await page.addInitScript(() => { navigator.share = data => { window.shared = data; return Promise.resolve(); }; });
    await page.goto(`${SITE}#/song/kan-du-laere-meg.cho`);
    await page.click("#share");
    const shared = await page.evaluate(() => window.shared);
    expect(shared.title).toBe("Kan du lære mæ? - Kristian Kristensen");
    expect(shared.url).toBe(`${SITE}#/song/kan-du-laere-meg.cho`);
    await page.goto(shared.url);                                   // the link opens that song
    await expect(page.locator("header h1")).toContainText("Kan du lære mæ?");
  });

  test("share copies the link where there's no share sheet", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(SITE).origin });
    await page.addInitScript(() => { delete Navigator.prototype.share; });
    await page.goto(`${SITE}#/song/kan-du-laere-meg.cho`);
    await page.click("#share");
    await expect(page.locator(".toast")).toHaveText("Link copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${SITE}#/song/kan-du-laere-meg.cho`);
  });

  test("✎ opens a Change a song issue", async ({ page }) => {
    await page.goto(`${SITE}#/song/kan-du-laere-meg.cho`);
    const href = await page.locator('a[title="Request a change"]').getAttribute("href");
    const q = new URL(href).searchParams;
    expect(q.get("template")).toBe("song-change.yml");
    expect(q.get("file")).toBe("kan-du-laere-meg.cho");
    expect(q.get("song")).toBe("Kan du lære mæ? - Kristian Kristensen");
  });

  test("every song opens without errors or sideways scrolling", async ({ page }) => {
    for (const s of songs) {
      await page.goto(`${SITE}#/song/${encodeURIComponent(s.file)}`);
      await expect(page.locator("h1")).toContainText(title(s));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), s.file).toBe(true);
      // every chord sits right above its word: no chord + word pair taller than ~3 lines of text
      // (a style leaking onto chords once pushed trailing chords far above their line)
      const tallest = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll(".seg")].map(e => e.getBoundingClientRect().height)));
      const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".sheet")).fontSize));
      expect(tallest, `${s.file}: a chord/word box is ${tallest}px tall`).toBeLessThan(size * 3);
    }
  });

  test("two columns on wide screens", async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(`${SITE}#/song/fix-you.cho`);
    expect(await page.locator(".sheet").evaluate(e => getComputedStyle(e).columnCount)).toBe("2");
  });
});

test.describe("links", () => {
  test("old and broken links don't break the app", async ({ page }) => {
    await page.goto(`${SITE}#/song/%E0%A4%A`);
    await expect(page.locator("h1")).toContainText("Songbook");
    await page.goto(`${SITE}#/edit/fix-you.cho`);
    await expect(page.locator("h1")).toHaveText("Fix You - Coldplay");
    await page.goto(`${SITE}#/new`);
    await expect(page.locator("h1")).toContainText("Songbook");
    await page.goto(`${SITE}#/song/no-such-song.cho`);
    await expect(page.locator("h1")).toContainText("Songbook");
  });

  test("pull request preview", async ({ page, context }) => {
    await context.route("https://raw.githubusercontent.com/**", route =>
      route.request().url().endsWith("/songs/new-song.cho")
        ? route.fulfill({ body: "{title: New Song}\n{artist: Someone}\n{key: G}\n\n{start_of_chorus}\n[G]La la [C]la [Chorus]\n{end_of_chorus}\n\n{chorus}\n",
            headers: { "access-control-allow-origin": "*" } })
        : route.fulfill({ status: 404, body: "404", headers: { "access-control-allow-origin": "*" } }));
    await page.goto(`${SITE}#/preview/song/issue-99/new-song.cho`);
    await expect(page.locator("h1")).toHaveText("New Song - Someone");
    await expect(page.locator(".meta .badge")).toContainText("preview of song/issue-99");
    await expect(page.locator('a[title="Request a change"]')).toHaveCount(0);
    await expect(page.locator(".ref")).toHaveCount(1);
    await page.click("[data-a='t+']");                          // chords move, a bracketed label doesn't
    await expect(page.locator(".sheet")).toContainText("Ab");
    await expect(page.locator(".sheet")).toContainText("Chorus");
    await expect(page.locator(".sheet")).not.toContainText("Dbhorus");
    await page.goto(`${SITE}#/preview/song/issue-99/missing.cho`);
    await expect(page.locator(".empty")).toContainText("Couldn't load this preview");
    await page.goto(`${SITE}#/preview/x/../../evil.js`);
    await expect(page.locator(".empty")).toContainText("isn't valid");
  });
});
