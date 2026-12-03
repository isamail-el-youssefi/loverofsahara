/**
 * Owner-only reviews API, used by /admin/ (public/admin/index.html).
 *   GET    /api/admin/reviews          every review, newest first (includes reviewer emails)
 *   PATCH  /api/admin/reviews          JSON { id, reply }: save the public reply, an empty reply removes it
 *   DELETE /api/admin/reviews?id=<id>  delete a review and its uploaded photos
 * Every request needs "Authorization: Bearer <URL-encoded password>", checked against the ADMIN_PASSWORD secret.
 */
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
interface Env {
  DB: { prepare(sql: string): D1Statement };
  PHOTOS?: { delete(keys: string[]): Promise<unknown> };
  PHOTOS_BASE_URL?: string;
  ADMIN_PASSWORD?: string;
}
type Handler = (ctx: { request: Request; env: Env }) => Promise<Response>;

const MIN_PASSWORD = 10;
const MAX_REPLY = 1500;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/** Returns an error response, or null when the password is right. */
async function deny(request: Request, env: Env): Promise<Response | null> {
  const secret = env.ADMIN_PASSWORD ?? "";
  if (secret.length < MIN_PASSWORD) return json({ error: `Admin is off: set an ADMIN_PASSWORD secret of at least ${MIN_PASSWORD} characters.` }, 503);
  let given = "";
  try {
    given = decodeURIComponent((request.headers.get("Authorization") ?? "").replace(/^Bearer /, ""));
  } catch {
    /* malformed header: treated as a wrong password */
  }
  // Compare fixed-length digests so the timing says nothing about the password.
  const [a, b] = await Promise.all([sha256(given), sha256(secret)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  if (diff === 0) return null;
  await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
  return json({ error: "Wrong password." }, 401);
}

export const onRequestGet: Handler = async ({ request, env }) => {
  const no = await deny(request, env);
  if (no) return no;
  const { results } = await env.DB.prepare(
    "SELECT id, trip, name, email, rating, comment, date, photos, reply_text, reply_date FROM reviews ORDER BY created_at DESC",
  ).all();
  return json({ reviews: results });
};

export const onRequestPatch: Handler = async ({ request, env }) => {
  const no = await deny(request, env);
  if (no) return no;
  const body = (await request.json().catch(() => null)) as { id?: unknown; reply?: unknown } | null;
  if (!body || typeof body.id !== "string" || typeof body.reply !== "string") return json({ error: "Invalid request." }, 400);
  const reply = body.reply.trim();
  if (reply.length > MAX_REPLY) return json({ error: `Replies are limited to ${MAX_REPLY} characters.` }, 400);
  const date = reply ? new Date().toISOString().slice(0, 10) : null;
  await env.DB.prepare("UPDATE reviews SET reply_text = ?, reply_date = ? WHERE id = ?")
    .bind(reply || null, date, body.id)
    .run();
  return json({ ok: true, reply_text: reply || null, reply_date: date });
};

export const onRequestDelete: Handler = async ({ request, env }) => {
  const no = await deny(request, env);
  if (no) return no;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return json({ error: "Invalid request." }, 400);

  const { results } = await env.DB.prepare("SELECT photos FROM reviews WHERE id = ?").bind(id).all<{ photos: string }>();
  const row = results[0];
  if (!row) return json({ error: "That review no longer exists." }, 404);

  // Only photos in our own bucket can be removed; old imported reviews point at ImageKit.
  const base = (env.PHOTOS_BASE_URL ?? "").replace(/\/$/, "") + "/";
  const keys = (JSON.parse(row.photos || "[]") as string[]).filter((u) => base !== "/" && u.startsWith(base)).map((u) => u.slice(base.length));
  if (keys.length && env.PHOTOS) await env.PHOTOS.delete(keys);

  await env.DB.prepare("DELETE FROM reviews WHERE id = ?").bind(id).run();
  return json({ ok: true });
};
