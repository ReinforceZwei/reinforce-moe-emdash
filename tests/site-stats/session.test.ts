import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { isSignedIn, sessionToken } from "../../src/plugins/site-stats/lib/session.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = originalFetch;
});

test("sessionToken reads the production and dev cookie names", () => {
	assert.equal(sessionToken("__Host-astro-session=abc123"), "abc123");
	assert.equal(sessionToken("other=1; astro-session=def456; foo=bar"), "def456");
	assert.equal(sessionToken("other=1;__Host-astro-session=ghi789"), "ghi789");
	assert.equal(sessionToken("astro-session-extra=nope"), null);
	assert.equal(sessionToken("foo=1; __Host-other=1"), null);
	assert.equal(sessionToken(""), null);
});

test("isSignedIn asks the auth API for a __Host- session and caches the verdict", async () => {
	const calls: Array<{ url: string; cookie: string | null }> = [];
	globalThis.fetch = (async (input: any, init?: any) => {
		calls.push({ url: String(input), cookie: init?.headers?.cookie ?? null });
		return new Response("{}", { status: 200 });
	}) as typeof fetch;

	const request = new Request("https://reinforce.moe/_emdash/api/plugins/site-stats/track", {
		headers: { cookie: "theme=dark; __Host-astro-session=prod-token-1" },
	});
	assert.equal(await isSignedIn(request), true);
	assert.equal(await isSignedIn(request), true);
	assert.equal(calls.length, 1);
	assert.equal(calls[0]!.url, "https://reinforce.moe/_emdash/api/auth/me");
	assert.equal(calls[0]!.cookie, "theme=dark; __Host-astro-session=prod-token-1");
});

test("isSignedIn still reads a legacy astro-session cookie", async () => {
	globalThis.fetch = (async () => new Response("{}", { status: 200 })) as typeof fetch;
	const request = new Request("https://reinforce.moe/_emdash/api/plugins/site-stats/track", {
		headers: { cookie: "astro-session=legacy-token-1" },
	});
	assert.equal(await isSignedIn(request), true);
});

test("isSignedIn returns false without a session cookie and does not call the API", async () => {
	let called = false;
	globalThis.fetch = (async () => {
		called = true;
		return new Response("{}", { status: 200 });
	}) as typeof fetch;
	const request = new Request("https://reinforce.moe/_emdash/api/plugins/site-stats/track", {
		headers: { cookie: "theme=dark" },
	});
	assert.equal(await isSignedIn(request), false);
	assert.equal(called, false);
});
