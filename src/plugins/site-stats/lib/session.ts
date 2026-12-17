/**
 * Public routes always see `ctx.user === null`, so "is an editor browsing?" has to be asked of
 * the auth API. Only a signed-in browser carries a session cookie, so anonymous visitors never
 * trigger the lookup. Fails open: if the check errors the hit is counted.
 *
 * EmDash 1.8 renamed the session cookie to `__Host-astro-session` in production builds (under
 * `astro dev` it keeps `astro-session`), and a browser signed in before the upgrade can still
 * present the old name on its first request. Accept both names.
 */
const verdicts = new Map<string, { at: number; signedIn: boolean }>();

/** The session token from a `Cookie` header, for either EmDash cookie name. */
export function sessionToken(cookieHeader: string): string | null {
	const match = /(?:^|;\s*)(?:__Host-)?astro-session=([^;]+)/.exec(cookieHeader);
	return match?.[1] ?? null;
}

export async function isSignedIn(request: Request): Promise<boolean> {
	const cookie = request.headers.get("cookie") ?? "";
	const token = sessionToken(cookie);
	if (!token) return false;
	const hit = verdicts.get(token);
	if (hit && Date.now() - hit.at < 60_000) return hit.signedIn;
	try {
		const res = await fetch(new URL("/_emdash/api/auth/me", request.url), {
			headers: { cookie, "x-emdash-request": "1" },
			signal: AbortSignal.timeout(1_500),
		});
		const signedIn = res.status === 200;
		if (verdicts.size > 200) verdicts.clear();
		verdicts.set(token, { at: Date.now(), signedIn });
		return signedIn;
	} catch {
		return false;
	}
}
