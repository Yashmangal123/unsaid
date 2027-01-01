import { chromium } from "playwright-core";
import assert from "node:assert";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

// Walks through the whole product in Chrome. Start the app first. Pass another address to test a live copy.
const url = process.argv[2] || "http://localhost:8000";
const shots = mkdtempSync(`${tmpdir()}/unsaid-`);
const errors = [];
const browser = await chromium.launch({ channel: "chrome", args: process.getuid?.() === 0 ? ["--no-sandbox"] : [] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });
const p = await context.newPage();
p.setDefaultTimeout(8000);
p.on("pageerror", (e) => errors.push(e.message));
p.on("dialog", (d) => d.accept());

const guesses = (t) => p.waitForFunction((t) => document.querySelector(".big")?.innerText === t, t);
const card = (t) => p.waitForFunction((t) => document.querySelector(".card .topic, .card h2")?.innerText.startsWith(t), t).catch(async () => { throw new Error(`Expected the card "${t}" but saw: ${await p.locator(".card").innerText()}`); });
const shot = (name, fullPage = true) => p.screenshot({ path: `${shots}/${name}.png`, fullPage });
const copied = () => p.evaluate(() => navigator.clipboard.readText());
const PICKLES = "Hi! I need a nice website for my grandmother's pickles. It should have a home page, a pickles page and a contact page with an order form. I'll send the photos and prices. Can you do it ASAP? My budget is 15,000 rupees.";
const TURF = "Booking page for our cricket turf, 6 am to 11 pm, live by 20 January, 25,000 rupees.";
const type = (text) => p.fill("#request", text);
const press = (name) => p.getByRole("button", { name, exact: true }).click();

// Bad input
await p.goto(url);
await shot("1-paste");
await press("Find what they missed");
await p.waitForSelector("text=Paste the client's message first");
await p.fill("#request", "hello there");
await press("Find what they missed");
await p.waitForSelector("text=could not find a project request");

// One question at a time
await type(PICKLES);
await press("Find what they missed");
await guesses("7 guesses");
await card("At least 192 different projects fit");
await shot("1b-two-builders");
await press("Close the gaps");
await card("How features behave");
await shot("2-question");
await press("Ask the client");
await card("Deadline");
await press("I have an answer");
await p.getByLabel("by a fixed date").check();
await press("The client told me this");
await p.waitForSelector("text=Add the detail");
await p.fill("#detail", "14 February");
await press("The client told me this");
await guesses("6 guesses");
await card("What “done” means");
await press("Ask the client");
await card("Who approves");
await press("Skip");
await card("Visual style");
await press("I have an answer");
await p.getByLabel("something else").check();
await press("This is my guess");
await p.waitForSelector("text=Type the answer first.");
await p.fill("#detail", "white and green");
await press("This is my guess");
await card("Technical limits");
await guesses("6 guesses"); // a guess still counts
await press("Skip");
await card("Purpose and audience");
await press("Ask the client");
await card("That was the last gap");
await shot("3-done");

// The cross-out test
await p.click("button.proof:has-text('order form')");
await guesses("7 guesses");
await p.click("button.proof.struck");
await guesses("6 guesses");

// Smaller details
await p.getByRole("button", { name: /^Go through 12 smaller details/ }).click();
await p.waitForSelector("text=Smaller detail 1 of 12");

// The message, then a reply after the page was closed
await p.getByRole("button", { name: "Next: send 3 questions" }).click();
await press("Copy message");
const message = await copied();
assert(message.includes("1. When someone uses the order form") && message.includes("3. What matters most") && !message.includes("4."));

// The client opens the link on a phone, taps the answers and sends one line back
const client = await (await browser.newContext({ viewport: { width: 375, height: 740 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
client.setDefaultTimeout(8000);
client.on("pageerror", (e) => errors.push(e.message));
await client.goto(message.match(/http\S+/)[0]);
await client.getByLabel("they pay online").check();
await client.getByLabel("that, plus one round of changes").check();
await client.getByLabel("something else").last().check();
await client.fill("#d2", "a simple price list");
assert.equal(await client.locator(".reply-line").innerText(), "1A, 2B, 3C a simple price list");
await client.getByRole("button", { name: "Copy my reply" }).click();
assert(await client.evaluate(() => document.documentElement.scrollWidth <= 375 && localStorage.length === 0));
await client.screenshot({ path: `${shots}/client.png`, fullPage: true });
await client.goto(`${url}/#ask=nonsense`);
await client.reload();
await client.waitForSelector("text=This link is incomplete");
await p.fill("#reply", "ok thanks");
await press("Update the brief");
await p.waitForSelector("text=No answers found");
await p.reload();
await p.fill("#reply", "1A, 2B, 3C a simple price list");
await press("Update the brief");
await p.waitForSelector("text=3 answers added. 3 guesses left.");
await p.fill("#item", "Logo");
await p.keyboard.press("Enter");
await press("Copy checklist");
assert((await copied()).includes("Logo (added by the builder)"));

// An editable brief
assert((await p.inputValue("#brief")).includes("Deadline: 14 February (told to the builder)"));
assert((await p.inputValue("#brief")).includes("Builder's guesses, not agreed by the client\n- Visual style: white and green"));
await p.fill("#brief", "My own brief");
await press("Copy brief");
assert.equal(await copied(), "My own brief\n\nEdited by the builder after the review.");
await press("Undo my edits");
await shot("4-finish");
await press("See what is left");
await p.waitForSelector("summary:has-text('Online payment')"); // opened by the reply
await card("Who approves");

// The steps are not links. The logo, Back, Next and the browser's own buttons move between them
const home = () => press("Unsaid, home");
const at = (t) => p.waitForSelector(`nav li[aria-current]:has-text("${t}")`);
assert.equal(await p.locator("nav button, nav a").count(), 0);
await home();
await at("Client request");
await press("Continue");
await guesses("3 guesses"); // going home loses nothing
await p.goBack();
await at("Client request");
await p.goForward();
await at("Gap review");

// The client changes their message: other answers stay, and the new words win over an old answer
const editText = async (change) => {
  await press("Edit the client's message");
  await p.fill("#message", change(await p.inputValue("#message")));
  await press("Save");
};
await editText(() => "hello");
await p.waitForSelector("text=could not find a project request");
await press("Cancel");
await p.click("button.proof:has-text('pickles page')");
await p.waitForSelector("button.proof.struck");
await editText((t) => `Hello again! ${t.replace("ASAP", "by 20 March")}`);
await p.waitForSelector(".line:has-text('Deadline'):has-text('20 March')");
assert.equal(await p.locator("button.proof.struck").innerText(), "pickles page");
assert(await p.locator(".line:has-text('Visual style'):has-text('white and green')").count());
await press("Edit the client's message");
await shot("3b-edit");
await press("Cancel");

// A new message on the first page replaces the review only when asked. Then start over and repeat the same request
await home();
await type(TURF);
await press("Keep current review");
await p.waitForSelector(".line:has-text('20 March')");
await home();
await press("Start over");
assert.equal(await p.inputValue("#request"), "");
await p.goBack();
await p.waitForSelector("#request"); // no review left to go back to
await type(PICKLES);
await press("Find what they missed");
await guesses("7 guesses");
await home();

// Markup in a message is shown as text, and unused sentences are marked
await p.fill("#request", "Build a site. <img src=x onerror=alert(1)> My uncle had a bakery for many years.");
await press("Find what they missed");
await guesses("11 guesses");
await press("Close the gaps");
assert(await p.locator(".unread").count());

// The server cannot be reached
await p.route("**/api/**", (r) => r.abort());
await press("Ask the client");
await p.waitForSelector("text=Could not reach the server");
await editText((t) => `${t} More.`);
await p.waitForSelector(".message >> text=Could not reach the server");
await press("Back to request");
await type(TURF);
await press("Find what they missed");
await p.waitForSelector("text=Could not reach the server");

// A phone, the keyboard only, and damaged saved data
const phone = await (await browser.newContext({ viewport: { width: 375, height: 740 }, reducedMotion: "reduce" })).newPage();
phone.on("pageerror", (e) => errors.push(e.message));
await phone.addInitScript(() => localStorage.setItem("unsaid-v3", "{broken"));
await phone.goto(url);
await phone.focus("#request");
await phone.keyboard.type(TURF);
await phone.keyboard.press("Tab");
await phone.keyboard.press("Enter");
await phone.waitForSelector(".card");
assert.equal(await phone.locator(".big").innerText(), "7 guesses");
await phone.keyboard.press("Tab");
await phone.keyboard.press("Enter");
await phone.waitForSelector("text=Gap 1 of 7");
await phone.keyboard.press("Tab"); // the card heading has focus, so the next stop is its main button
await phone.keyboard.press("Enter");
await phone.waitForSelector("text=Gap 2 of 7");
const fits = () => phone.evaluate(() => document.documentElement.scrollWidth <= 375);
assert(await fits());
await phone.screenshot({ path: `${shots}/5-phone.png`, fullPage: true });
await phone.click("button:has-text('Next:')");
assert(await fits());
await phone.screenshot({ path: `${shots}/6-phone-finish.png`, fullPage: true });

// Work saved by an older version: the message survives, and the page is never empty
const old = await (await browser.newContext()).newPage();
old.on("pageerror", (e) => errors.push(e.message));
await old.goto(url);
const review = { text: "A shop site", mode: "basic", proposals: [], result: { decisions: [], guess_count: 0 } }; // no "builders" or "fits"
const openWith = async (key) => {
  await old.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(v)); }, [key, { draft: "A shop site", review, step: "review" }]);
  await old.reload();
};
await openWith("unsaid-v2");
assert.equal(await old.inputValue("#request"), "A shop site");
await openWith("unsaid-v3");
await old.click("text=Start the review again");
await old.waitForSelector("#request");
assert.equal(await old.inputValue("#request"), "A shop site");
await old.click("button:has-text('Find what they missed')");
await old.waitForSelector(".card");

await browser.close();
assert.deepEqual(errors, []);
console.log(`Journey passed. Screenshots: ${shots}`);
