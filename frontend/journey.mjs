import { chromium } from "playwright-core";
import assert from "node:assert";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

// Walks through the whole product in Chrome. Start the app first. Pass another address to test a live copy.
const shots = mkdtempSync(`${tmpdir()}/unsaid-`);
const b = await chromium.launch({ channel: "chrome", args: process.getuid?.() === 0 ? ["--no-sandbox"] : [] });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
const p = await ctx.newPage(); p.setDefaultTimeout(5000);
p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
const url = process.argv[2] || "http://localhost:8000";
const big = () => p.locator(".big").innerText();
const until = async (t) => { await p.waitForFunction((t) => document.querySelector(".big")?.innerText === t, t); };
await p.goto(url); await p.screenshot({ path: `${shots}/0.png` });
await p.click("text=Find the guesses"); assert(await p.locator(".error").innerText());
await p.fill("#request", "hello there"); await p.click("text=Find the guesses"); await p.waitForSelector("text=could not find a project request");
await p.click("text=Pickle shop"); await p.click("text=Find the guesses"); await until("7 guesses");
await p.screenshot({ path: `${shots}/1.png`, fullPage: true });
await p.click("button.proof:has-text('order form')"); await until("8 guesses"); await p.screenshot({ path: `${shots}/2.png` });
await p.click("button.proof.struck"); await until("7 guesses");
await p.click("text=Copy message"); const msg = await p.evaluate(() => navigator.clipboard.readText()); assert(msg.includes("1. When someone uses the order form"));
await p.fill("#reply", "ok thanks"); await p.click("text=Update the brief"); await p.waitForSelector("text=No answers found");
// The page is closed while the client thinks about it.
await p.reload(); await until("7 guesses");
await p.fill("#reply", "1A, 2A 14 February, 3B, 4A"); await p.click("text=Update the brief"); await until("3 guesses");
await p.waitForSelector("summary:has-text('Online payment')");
await p.click("[aria-label='Add your guess for Visual style']"); await p.keyboard.type("white and green"); await p.keyboard.press("Enter");
await p.waitForSelector("text=Builder's guesses"); assert.equal(await big(), "3 guesses");
await p.fill("#item", "Logo"); await p.keyboard.press("Enter"); await p.click("text=Copy checklist");
assert((await p.evaluate(() => navigator.clipboard.readText())).includes("Logo (added by the builder)"));
await p.click("text=Copy brief"); assert((await p.evaluate(() => navigator.clipboard.readText())).includes("Deadline: 14 February"));
await p.screenshot({ path: `${shots}/3.png`, fullPage: true });
await p.click("text=Review again"); await until("7 guesses"); await p.click("text=Review again"); await until("7 guesses");
p.on("dialog", (d) => d.accept()); await p.click("text=Start over"); assert.equal(await p.locator("#request").inputValue(), ""); assert.equal(await p.locator(".big").count(), 0);
await p.fill("#request", "Build a site. <img src=x onerror=alert(1)> My uncle had a bakery for many years."); await p.click("text=Find the guesses"); await until("11 guesses"); assert(await p.locator(".unread").count());
// Server unreachable
await p.route("**/api/**", (r) => r.abort()); await p.click("text=Review again"); await p.waitForSelector("text=Could not reach the server"); await p.unroute("**/api/**");
// Keyboard only, phone size, damaged storage
const m = await (await b.newContext({ viewport: { width: 375, height: 740 } })).newPage(); m.on("pageerror", (e) => errs.push(e.message));
await m.addInitScript(() => localStorage.setItem("unsaid-v1", "{broken")); await m.goto(url);
await m.focus("#request"); await m.keyboard.type("Booking page for our cricket turf, 6 am to 11 pm, live by 20 January, 25,000 rupees."); await m.keyboard.press("Tab"); await m.keyboard.press("Enter");
await m.waitForSelector(".big"); assert.equal(await m.locator(".big").innerText(), "7 guesses");
assert.equal(await m.evaluate(() => document.documentElement.scrollWidth), 375); await m.screenshot({ path: `${shots}/4.png`, fullPage: true });
assert.deepEqual(errs.filter((e) => !/Failed to load resource/.test(e)), []);
console.log(`Journey passed. Screenshots: ${shots}`);
await b.close();
