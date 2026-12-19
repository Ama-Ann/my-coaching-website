// Password lock for Hai Pham's Corner (/corner/).
//
// The Corner is for the coach's own use only. Netlify runs this before serving anything
// under /corner, and the browser shows its standard sign-in box.
//
// The password is NOT in this (public) repository. It is read from the Netlify environment
// variable CORNER_PASSWORD (Site configuration → Environment variables). Any username works;
// only the password is checked. If the variable is missing, the Corner stays locked
// for everyone (it fails closed) rather than opening up.
//
// Client notes never reach the server either way: they live only in the coach's browser
// (localStorage). This lock keeps the Corner itself out of public view.

const REALM = "Hai Pham's Corner";

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

// Compare fixed-length digests so the check takes the same time however close a guess is.
async function samePassword(given, expected) {
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function passwordFrom(request) {
  const header = request.headers.get("authorization") || "";
  const [scheme, encoded] = header.split(" ");
  if (!scheme || scheme.toLowerCase() !== "basic" || !encoded) return null;
  try {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder().decode(bytes); // "username:password"
    const i = decoded.indexOf(":");
    return i < 0 ? null : decoded.slice(i + 1);
  } catch {
    return null;
  }
}

const PRIVATE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

function askToSignIn() {
  return new Response("This page is private.", {
    status: 401,
    headers: {
      ...PRIVATE,
      "Content-Type": "text/plain; charset=utf-8",
      "WWW-Authenticate": `Basic realm="${REALM}", charset="UTF-8"`,
    },
  });
}

export default async (request, context) => {
  const expected = globalThis.Netlify?.env?.get("CORNER_PASSWORD");
  if (!expected) {
    return new Response("This page is private and not set up yet.", {
      status: 503,
      headers: { ...PRIVATE, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const given = passwordFrom(request);
  if (given === null || !(await samePassword(given, expected))) return askToSignIn();

  const response = await context.next();
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(PRIVATE)) out.headers.set(k, v);
  return out;
};

export const config = { path: ["/corner", "/corner/*"] };
