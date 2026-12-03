// End-to-end tests of the songbook app, in Chrome at phone size, against the built site.
import { test, expect } from "@playwright/test";
import { SITE, serveSite, songs, meta, watchErrors } from "./helpers.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = "_site";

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
    await expect(page.locator('a[title="Request a song"]')).toHaveAttribute("href", /issues\/new\/choose$/);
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

test.describe("chord diagrams", () => {
  test("tap a chord to see how to play it; tap elsewhere to close", async ({ page }) => {
    await page.goto(`${SITE}#/song/let-it-be.cho`);
    await page.locator(".seg .c", { hasText: /^F$/ }).first().click();
    const pop = page.locator(".chordpop");
    await expect(pop).toHaveAttribute("data-chord", "F");
    await expect(pop.locator("b")).toHaveText("F");
    await expect(pop.locator("rect.dot")).toHaveCount(1);                    // F is a barre chord
    await page.locator(".seg .c", { hasText: /^Am$/ }).first().click();       // another chord, through the diagram
    await expect(pop).toHaveAttribute("data-chord", "Am");
    await expect(pop.locator("circle.dot")).toHaveCount(3);
    await expect(pop.locator("circle.open")).toHaveCount(2);                 // open A and high e
    await page.locator("header h1").click();                                 // anywhere else closes it
    await expect(pop).toHaveCount(0);
  });

  test("the song's chords, collapsible at the top", async ({ page }) => {
    await page.goto(`${SITE}#/song/let-it-be.cho`);
    const list = page.locator(".chordlist");
    const inSong = [...new Set(await page.locator(".sheet .seg .c, .sheet .chordrow b").allInnerTexts())]
      .map(t => t.trim()).filter(t => t && !/^N\.?C/.test(t));
    await expect(list.locator("summary")).toHaveText(`Chords (${inSong.length})`);
    await expect(list).not.toHaveAttribute("open", "");                      // closed at first
    await list.locator("summary").click();
    expect(await list.locator("button").evaluateAll(bs => bs.map(b => b.dataset.chord))).toEqual(inSong);  // each once, in order
    await expect(list.locator("button svg")).toHaveCount(inSong.length);
    await page.reload();
    await expect(page.locator(".chordlist")).toHaveAttribute("open", "");     // open stays open
    await page.locator(".grp", { hasText: "key" }).getByRole("button", { name: "+" }).click();
    await expect(page.locator(".chordlist button").first()).not.toHaveAttribute("data-chord", inSong[0]);   // follows the key
    await page.locator(".chordlist button").first().click();                  // tap: the full diagram with ‹ ›
    const name = await page.locator(".chordlist button").first().getAttribute("data-chord");
    await expect(page.locator(".chordpop")).toHaveAttribute("data-chord", name);
    const mini = await page.locator(".chordlist button").first().locator("svg").innerHTML();
    await page.getByRole("button", { name: "Next shape" }).click();
    expect(await page.locator(".chordlist button").first().locator("svg").innerHTML()).not.toBe(mini);  // list follows ‹ ›
  });

  test("‹ › shows other ways to play the chord", async ({ page }) => {
    await page.goto(`${SITE}#/song/let-it-be.cho`);
    await page.locator(".seg .c", { hasText: /^C$/ }).first().click();
    const pop = page.locator(".chordpop");
    await expect(pop.locator(".nav span")).toHaveText(/^1 of ([3-9])$/);    // at least 3 shapes
    const first = await pop.locator("svg").innerHTML();
    await pop.getByRole("button", { name: "Next shape" }).click();
    await expect(pop.locator(".nav span")).toHaveText(/^2 of /);              // still open, on the next one
    expect(await pop.locator("svg").innerHTML()).not.toBe(first);
    await pop.getByRole("button", { name: "Previous shape" }).click();
    await pop.getByRole("button", { name: "Previous shape" }).click();        // wraps round to the last
    await expect(pop.locator(".nav span")).toHaveText(/^(\d) of \1$/);
  });

  test("chords in a chord-only row (intro, solo, x2) open their diagram too", async ({ page }) => {
    const song = songs.find(s => /^\s*\[[A-G][^\]]*\](\s*\[[A-G][^\]]*\])+\s*(x\d+)?\s*$/m.test(readFileSync(join(ROOT, "songs", s.file), "utf8")));
    await page.goto(`${SITE}#/song/${song.file}`);
    const chord = page.locator(".chordrow b").first();
    const name = (await chord.innerText()).trim();
    await chord.click();
    await expect(page.locator(".chordpop")).toHaveAttribute("data-chord", name);
    await page.locator(".chordrow b").nth(1).click();                         // the next one in the same row
    await expect(page.locator(".chordpop")).toHaveAttribute("data-chord", (await page.locator(".chordrow b").nth(1).innerText()).trim());
  });

  test("the diagram follows the key: a transposed chord shows its own shape", async ({ page }) => {
    await page.goto(`${SITE}#/song/let-it-be.cho`);
    await page.locator(".grp", { hasText: "key" }).getByRole("button", { name: "+" }).click();   // C → C#/Db
    const chord = page.locator(".seg .c").first();
    const name = (await chord.innerText()).trim();
    expect(name).not.toBe("C");
    await chord.click();
    await expect(page.locator(".chordpop b")).toHaveText(name);
    await expect(page.locator(".chordpop .fr")).toHaveText(/\dfr/);          // a barre chord up the neck
  });

  test("every chord has at least 3 real shapes, each playing exactly its notes", async ({ page }) => {
    const chords = [...new Set(readdirSync(join(ROOT, "songs")).filter(f => f.endsWith(".cho"))
      .flatMap(f => [...readFileSync(join(ROOT, "songs", f), "utf8").matchAll(/\[([A-G][^\]]*)\]/g)].map(m => m[1])))];
    await page.goto(SITE);
    const problems = await page.evaluate(chords => {
      // the notes a shape sounds (standard tuning) vs the notes of the chord it's named after
      const IV = { "": [0,4,7], m: [0,3,7], "7": [0,4,7,10], m7: [0,3,7,10], maj7: [0,4,7,11], sus4: [0,5,7],
        sus2: [0,2,7], "5": [0,7], "6": [0,4,7,9], m6: [0,3,7,9], add9: [0,4,7,2], "9": [0,4,7,10,2],
        m9: [0,3,7,10,2], dim: [0,3,6], dim7: [0,3,6,9], aug: [0,4,8] };
      const check = (name, frets, quality, bass) => {
        const p = parseChord(name), q = quality ?? p.quality;
        const notes = frets.map((f, i) => f == null ? null : (TUNING[i] + f) % 12);
        const sounded = new Set(notes.filter(n => n != null));
        const tones = new Set(IV[q].map(i => (p.root + i) % 12));
        if (bass != null) tones.add(bass);
        const out = [];
        if ([...sounded].some(n => !tones.has(n))) out.push("a wrong note");
        if (IV[q].some(i => (i !== 7 || q === "5") && !sounded.has((p.root + i) % 12))) out.push("a missing note");
        if (notes.find(n => n != null) !== (bass ?? p.root)) out.push("the wrong bass");
        return out.length ? `${name} ${JSON.stringify(frets)}: ${out.join(", ")}` : null;
      };
      const problems = [];
      for (const [name, s] of Object.entries(OPEN_SHAPES)) problems.push(check(name, shapeOf(s), null, parseChord(name).bass));
      for (let r = 0; r < 12; r++) for (const q of Object.keys(BARRES)) {
        const f = barreShape(r, q);
        problems.push(f ? check(SHARP[r] + q, f, q, null) : `${SHARP[r] + q}: no shape`);
      }
      // every chord in the songbook, and some unusual ones: a real shape with exactly the chord's notes
      const unusual = ["Gadd#11", "Am(maj7)", "C13", "E7#9", "Bb6/9", "Am7b5", "C7b9", "Fm6", "Eaug", "Abdim", "Ab/Bb", "E7/G#"];
      for (const c of [...chords, ...unusual]) for (const shape of [chordShape(c), ...chordShapes(c)]) {
        const p = parseChord(c), tones = chordTones(p.suffix);
        if (!shape) { problems.push(`${c}: no diagram`); continue; }
        const notes = shape.frets.map((f, i) => f == null ? null : (TUNING[i] + f) % 12);
        const sounded = new Set(notes.filter(n => n != null));
        const allowed = new Set([...tones.needed, ...tones.optional].map(i => (p.root + i) % 12));
        if (p.bass != null) allowed.add(p.bass);
        if ([...sounded].some(n => !allowed.has(n))) problems.push(`${c} ${JSON.stringify(shape.frets)}: a wrong note`);
        if (tones.needed.some(i => !sounded.has((p.root + i) % 12))) problems.push(`${c} ${JSON.stringify(shape.frets)}: a missing note`);
        if (!shape.bass && notes.find(n => n != null) !== (p.bass ?? p.root)) problems.push(`${c}: the wrong bass`);
      }
      for (const c of chords) if (chordShapes(c).length < 3) problems.push(`${c}: fewer than 3 shapes`);
      return problems.filter(Boolean);
    }, chords);
    expect(problems).toEqual([]);
  });
});
