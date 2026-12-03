import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const database = process.env.DATABASE_URL ?? "";
assert.equal(process.env.GITHUB_ACTIONS, "true", "CI only");
assert.equal(process.env.NEXUS098_ISOLATED, "true", "explicit sandbox required");
assert.match(database, /^mysql:\/\/nexus097:nexus097_ci_fixture_only@127\.0\.0\.1:[0-9]+\/nexus097$/, "fixture database only");
const integrated = process.env.NEXUS100_ISOLATED === "true";
const sourceFile = "src/lib/nexus-memora2-runtime-100.ts";
let originalProvider, createdGrantTable=false;
const db = new PrismaClient();
const fixture = {id: "synthetic_nexus098_owner", email: "nexus098-owner@example.test", password: randomBytes(24).toString("hex")};
const expiry = new Date((Math.floor(Date.now()/1000)+900)*1000).toISOString();
const api = "/api/nexus/memora2/readiness";
const page = "/dashboard/nexus/rea/memora2-live";
const artifacts = await mkdtemp(join(tmpdir(), "nexus098-"));
const fontFixture = join(artifacts, "fonts.cjs");
await writeFile(fontFixture, "module.exports = new Proxy({}, { get: (_, key) => typeof key === 'string' && key.startsWith('https://fonts.googleapis.com/') ? '@font-face { font-family: LabFont; font-style: normal; font-weight: 100 900; font-display: swap; src: local(LabFont); }' : undefined });\n");
const port = await new Promise((resolve, reject) => {
  const server = createServer().once("error", reject).listen(0, "127.0.0.1", () => {
    const assigned = server.address().port;
    server.close(err => err ? reject(err) : resolve(assigned));
  });
});
const origin = "http://127.0.0.1:" + port;
let child;
let seeded = false;
let serverOutput = "";
let childError;
const cookies = new Map();
function receive(response) {
  for (const header of response.headers.getSetCookie()) {
    const token = header.split(";", 1)[0];
    const index = token.indexOf("=");
    if (index < 1) continue;
    const name = token.slice(0, index);
    const value = token.slice(index+1);
    if (value) cookies.set(name, value); else cookies.delete(name);
  }
  return response;
}
async function request(path, init = {}, authenticated = false, timeout = 90_000) {
  assert.ok(path.startsWith("/") && !path.startsWith("//"));
  const headers = new Headers(init.headers);
  if (authenticated) headers.set("cookie", Array.from(cookies, ([k,v]) => k+"="+v).join("; "));
  return fetch(origin+path, {...init, headers, redirect: "manual", signal: AbortSignal.timeout(timeout)});
}
async function login() {
  cookies.clear();
  const csrfResponse = receive(await request("/api/auth/csrf"));
  assert.equal(csrfResponse.status, 200);
  const {csrfToken} = await csrfResponse.json();
  assert.ok(csrfToken);
  const response = receive(await request("/api/auth/callback/credentials", {
    method: "POST",
    body: new URLSearchParams({csrfToken, email: fixture.email, password: fixture.password, callbackUrl: origin+page})
  }, true));
  assert.ok([302,303].includes(response.status), "credential callback must redirect");
  assert.ok(Array.from(cookies.keys()).some(name => /authjs\.session-token(?:\.\d+)?$/.test(name)), "session cookie expected");
  await response.body?.cancel();
  const session = await request("/api/auth/session", {}, true);
  assert.equal(session.status, 200);
  const identity = (await session.json()).user;
  assert.equal(identity?.id, fixture.id);
  return identity;
}
async function checkDenied(path, status) {
  const r = await request(path, {}, true);
  if (path === page) {
    // A streamed notFound page can already have sent a 200 status. Verify actual content also.
    assert.ok([status, 200].includes(r.status), "expected not-found semantics for " + path);
    const html = await r.text();
    assert.doesNotMatch(html, /Consulta autenticada do Memora 2/);
    if (r.status === 200) assert.match(html, /NEXT_HTTP_ERROR_FALLBACK;404|name="robots" content="noindex"/);
  } else {
    assert.equal(r.status, status, "expected rejection for " + path);
    assert.match(r.headers.get("cache-control") ?? "", /no-store/);
    await r.body?.cancel();
  }
}
try {
  assert.equal(await db.user.count(), 0, "lab database must be empty");
  await db.user.create({data:{id:fixture.id,email:fixture.email,password:await bcrypt.hash(fixture.password,10),role:"OWNER"}});
  seeded = true;
  if (integrated) {
    const original = await readFile(sourceFile, "utf8");
    const marker = "  return undefined; // NEXUS100_NO_PROVIDER";
    assert.ok(original.includes(marker), "production resolver must default closed");
    await db.$executeRaw(Prisma.sql`CREATE TABLE nexus100_lab_grant (
    grant_id VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    nexus_user_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    memora_owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    valid_until DATETIME(3) NOT NULL, revoked_at DATETIME(3) NULL)`);
    createdGrantTable = true;
    await db.$executeRaw(Prisma.sql`INSERT INTO nexus100_lab_grant
      (grant_id,nexus_user_id,memora_owner_id,valid_until)
      VALUES (${"grant_synthetic_web_lab_098"}, ${fixture.id}, ${"00000000-0000-4000-8000-000000000001"}, ${new Date(expiry)})`);
    originalProvider = original;
    await writeFile(sourceFile, "import {Prisma} from \"@prisma/client\";\nimport {prisma} from \"@/lib/prisma\";\nimport {payloadNexus084} from \"@/lib/nexus-memora2-bridge-084\";\nimport {createHmac,timingSafeEqual} from \"node:crypto\";\n" + "\n" + original.replace(marker, "\n const {NEXUS100_ISOLATED,GITHUB_ACTIONS,DATABASE_URL,NEXUS_MEMORA2_BRIDGE_SECRET}=process.env;\n if(NEXUS100_ISOLATED!==\"true\"||GITHUB_ACTIONS!==\"true\"||!/^mysql:\\/\\/nexus097:nexus097_ci_fixture_only@127\\.0\\.0\\.1:[0-9]+\\/nexus097$/.test(DATABASE_URL??\"\")||!NEXUS_MEMORA2_BRIDGE_SECRET) return undefined;\n const secret=NEXUS_MEMORA2_BRIDGE_SECRET;\n return {\n  check: async (grant, now)=>{\n   const rows=await prisma.$queryRaw<Array<{grant_id:string}>>(Prisma.sql`SELECT grant_id FROM nexus100_lab_grant\n    WHERE grant_id=${grant.grantId} AND nexus_user_id=${grant.nexusUserId}\n    AND memora_owner_id=${grant.memoraOwnerId} AND valid_until=${new Date(grant.expiresAt)}\n    AND valid_until>${now} AND revoked_at IS NULL LIMIT 2`);\n   return rows.length===1;\n  },\n  binding:{fetch:async(req)=>{\n    const expectedGrant={memoraOwnerId:\"00000000-0000-4000-8000-000000000001\",grantId:\"grant_synthetic_web_lab_098\"};\n    if(req.headers.has(\"cookie\")||req.headers.has(\"authorization\")||\n      req.headers.get(\"x-memora-nexus-owner\")!==expectedGrant.memoraOwnerId||\n      req.headers.get(\"x-memora-nexus-grant\")!==expectedGrant.grantId) return new Response(null,{status:403});\n    const ts=req.headers.get(\"x-memora-nexus-timestamp\")??\"\", nonce=req.headers.get(\"x-memora-nexus-nonce\")??\"\";\n    const sig=req.headers.get(\"x-memora-nexus-signature\")??\"\";\n    const expected=createHmac(\"sha256\",secret).update(payloadNexus084(ts,nonce,expectedGrant)).digest();\n    if(!/^[a-f0-9]{64}$/.test(sig)||!timingSafeEqual(expected,Buffer.from(sig,\"hex\")))return new Response(null,{status:403});\n    return Response.json({schema:\"MEMORA2_NEXUS_READINESS_V1\",source:\"MEMORA2_SCOPED_READONLY\",\n      items:[{id:\"m2_\"+\"c\".repeat(30),source:\"recorded\",status:\"PROCESSED\",createdAt:\"2026-11-27T12:00:00.000Z\",pdfVersion:1,hasSavedPdf:true,originalName:\"LAB_CANARY_MUST_NOT_BE_EXPOSED\"}]});\n  }},\n };"));
  }
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: database,
      AUTH_SECRET: randomBytes(48).toString("base64url"), AUTH_URL: origin,
      NEXTAUTH_URL: origin, NEXT_TELEMETRY_DISABLED: "1",
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontFixture, NEXUS_DEMO_ONLY: "false",
      NEXUS_MEMORA2_BRIDGE_ENABLED:"true", NEXUS_MEMORA2_BRIDGE_SECRET:randomBytes(48).toString("base64url"),
      NEXUS_MEMORA2_ORIGIN:"https://memora-bridge.internal", NEXUS_MEMORA2_ALLOWED_HOST:"memora-bridge.internal",
      GITHUB_ACTIONS: integrated ? "true" : "false", NEXUS100_ISOLATED: integrated ? "true" : "false",
      NEXUS_MEMORA2_OWNER_EMAIL:fixture.email, NEXUS_MEMORA2_IDENTITY_APPROVED:"true", NEXUS_MEMORA2_IDENTITY_REVOKED:"false",
      NEXUS_MEMORA2_APPROVED_NEXUS_USER_ID:fixture.id, NEXUS_MEMORA2_APPROVED_NEXUS_EMAIL:fixture.email,
      NEXUS_MEMORA2_APPROVED_MEMORA_OWNER_ID:"00000000-0000-4000-8000-000000000001",
      NEXUS_MEMORA2_ACCESS_GRANT_ID:"grant_synthetic_web_lab_098", NEXUS_MEMORA2_GRANT_EXPIRES_UTC:expiry
    },
    stdio: ["ignore","pipe","pipe"]
  });
  child.on("error", e => { childError = e; });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", b => {serverOutput = (serverOutput + b.toString()).slice(-12000);});
  for (let attempt=0;;attempt++) {
    if (childError) throw childError;
    if (child.exitCode !== null) throw Error("local Next process stopped");
    const res = await request("/api/auth/session", {}, false, 15_000).catch(()=>null);
    if (res?.ok) {await res.body?.cancel();break;}
    await res?.body?.cancel();
    assert.ok(attempt < 29, "local Next process did not become ready");
    await wait(1000);
  }
  const guest = await request(api);
  assert.equal(guest.status, 401);
  await guest.body?.cancel();
  const guestPage = await request(page);
  assert.ok([302,307,308].includes(guestPage.status));
  const loginLocation = new URL(guestPage.headers.get("location") ?? "/", origin);
  assert.equal(loginLocation.pathname, "/auth/login");
  await guestPage.body?.cancel();
  console.log("PASS guest API rejection and dashboard login redirect");

  assert.equal((await login()).role, "OWNER");
  const authorizedPage = await request(page, {}, true);
  assert.equal(authorizedPage.status, 200);
  assert.match(await authorizedPage.text(), /Consulta autenticada do Memora 2/);
  console.log("PASS HTTP Credentials login, JWT session and authenticated dashboard render");
  if (integrated) {
    const ready=await request(api,{},true);
    assert.equal(ready.status,200);
    assert.match(ready.headers.get("cache-control")??"", /no-store/);
    const raw=await ready.text();
    assert.doesNotMatch(raw,/LAB_CANARY_MUST_NOT_BE_EXPOSED|originalName/);
    const payload=JSON.parse(raw);
    assert.equal(payload.items.length,1);
    assert.equal(payload.items[0].readiness,"PDF_PRESENT_NOT_VALIDATED");
    assert.equal(payload.writes_performed,0);
    console.log("PASS actual HTTP route reached private signed fixture and stripped remote private fields");
    assert.equal(await db.$executeRaw(Prisma.sql`UPDATE nexus100_lab_grant SET revoked_at=${new Date()} WHERE grant_id=${"grant_synthetic_web_lab_098"}`),1);
    const stillOwner=await request("/api/auth/session",{},true);
    assert.equal((await stillOwner.json()).user?.role,"OWNER");
    await checkDenied(api,503);
    console.log("PASS persistent grant revocation denies next HTTP request with unchanged OWNER session");
  } else {
    await checkDenied(api,503);
    console.log("PASS default runtime has no private binding and no fallback");
  }

  await db.user.update({where:{id:fixture.id},data:{role:"STAFF"}});
  const oldSession = await request("/api/auth/session", {}, true);
  assert.equal((await oldSession.json()).user?.role, "OWNER", "session must still have old claims");
  await checkDenied(api, 403);
  await checkDenied(page, 404);
  console.log("PASS stale OWNER session rejected by API and page after MySQL role downgrade");

  assert.equal((await login()).role, "STAFF");
  await checkDenied(api, 403);
  await checkDenied(page, 404);
  console.log("PASS newly issued STAFF session cannot reach pilot");
} catch (error) {
  console.error(serverOutput.replaceAll(fixture.password, "[redacted]"));
  throw error;
} finally {
  if (child && child.exitCode === null) {
    const stopped = once(child, "exit").catch(()=>{});
    child.kill("SIGTERM");
    await Promise.race([stopped,wait(4000,undefined,{ref:false})]);
    if (child.exitCode === null) child.kill("SIGKILL");
  }
  if (originalProvider !== undefined) await writeFile(sourceFile, originalProvider);
  if (createdGrantTable) await db.$executeRaw(Prisma.sql`DROP TABLE nexus100_lab_grant`);
  if (seeded) await db.user.deleteMany({where:{id:fixture.id}});
  await db.$disconnect();
  await rm(artifacts,{force:true,recursive:true});
}
