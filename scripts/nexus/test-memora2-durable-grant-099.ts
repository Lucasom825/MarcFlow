import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { test } from "node:test";
import { Prisma, PrismaClient } from "@prisma/client";
import { payloadNexus084 } from "../../src/lib/nexus-memora2-bridge-084";
import { PRIVATE_ORIGIN_096 } from "../../src/lib/nexus-memora2-private-transport-096";
import { readMemoraWithDurableGrant099, type GrantCheck099 } from "../../src/lib/nexus-memora2-durable-grant-099";

assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.NEXUS099_ISOLATED, "true");
assert.match(process.env.DATABASE_URL??"", /^mysql:\/\/nexus097:nexus097_ci_fixture_only@127\.0\.0\.1:[0-9]+\/nexus097$/);
const config = {origin: PRIVATE_ORIGIN_096, secret: randomBytes(48).toString("base64url"),ownerEmail:"nexus099-owner@example.test"};
const grant={nexusUserId:"synthetic_nexus099_owner",memoraOwnerId:"00000000-0000-4000-8000-000000000001",grantId:"grant_synthetic_lab_099",expiresAt:Date.now()+600_000};
const report={schema:"MEMORA2_NEXUS_READINESS_V1",source:"MEMORA2_SCOPED_READONLY",items:[
  {id:"m2_"+"b".repeat(30),source:"recorded",status:"PROCESSED",createdAt:"2026-11-27T12:00:00.000Z",pdfVersion:1,hasSavedPdf:true}
]};

function lookup(db:PrismaClient):GrantCheck099 {
  return async (grant, now) => {
    const rows=await db.$queryRaw<Array<{grant_id:string}>>(Prisma.sql`
      SELECT grant_id FROM nexus099_lab_grant
      WHERE grant_id = ${grant.grantId} AND nexus_user_id = ${grant.nexusUserId}
        AND memora_owner_id = ${grant.memoraOwnerId} AND valid_until = ${new Date(grant.expiresAt)}
        AND valid_until > ${now} AND revoked_at IS NULL
      LIMIT 2`);
    return rows.length===1;
  };
}

test("disposable MySQL grant + HMAC v2 through injected private binding", async t=>{
  const admin=new PrismaClient(), read=new PrismaClient();
  let created=false;
  let calls=0;
  const binding={fetch:async(req:Request)=>{
    calls++;
    assert.equal(req.url, PRIVATE_ORIGIN_096+"/api/integrations/nexus/readiness");
    assert.equal(req.headers.has("cookie"),false);
    assert.equal(req.headers.has("authorization"),false);
    const proof=payloadNexus084(req.headers.get("x-memora-nexus-timestamp")!,req.headers.get("x-memora-nexus-nonce")!,grant);
    assert.equal(req.headers.get("x-memora-nexus-signature"),createHmac("sha256",config.secret).update(proof).digest("hex"));
    return Response.json(report);
  }};
  const revoke=()=>admin.$executeRaw(Prisma.sql`UPDATE nexus099_lab_grant SET revoked_at=${new Date()} WHERE grant_id=${grant.grantId}`);
  try {
    assert.equal(await admin.user.count(),0,"empty disposable database required");
    await admin.$executeRaw(Prisma.sql`CREATE TABLE nexus099_lab_grant (
      grant_id VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
      nexus_user_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      memora_owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      valid_until DATETIME(3) NOT NULL, revoked_at DATETIME(3) NULL)`);
    created=true;
    await admin.$executeRaw(Prisma.sql`INSERT INTO nexus099_lab_grant
      (grant_id,nexus_user_id,memora_owner_id,valid_until)
      VALUES (${grant.grantId},${grant.nexusUserId},${grant.memoraOwnerId},${new Date(grant.expiresAt)})`);
    const check=lookup(read);
    await t.test("reads only fixture state via verified private signature",async()=>{
      const r=await readMemoraWithDurableGrant099(config,grant,binding,check);
      assert.equal(r.items.length,1);
      assert.equal(r.items[0].readiness,"PDF_PRESENT_NOT_VALIDATED");
      assert.equal(r.writes_performed,0);
      assert.equal(calls,1);
    });
    await t.test("missing binding/store, unknown grant, wrong identity, expiry and DB error stop before transport",async()=>{
      const before=calls;
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,grant,undefined,check));
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,grant,binding,undefined));
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,{...grant,grantId:"grant_missing_lab_099"},binding,check));
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,{...grant,nexusUserId:"synthetic_other_099"},binding,check));
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,grant,binding,check,()=>grant.expiresAt));
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,grant,binding,async()=>{throw Error("fixture DB unavailable");}));
      assert.equal(calls,before);
    });
    await t.test("revocation committed during read suppresses the result",async()=>{
      const before=calls;
      await assert.rejects(()=>readMemoraWithDurableGrant099(config,grant,{fetch:async(req)=>{
        const r=await binding.fetch(req);
        assert.equal(await revoke(),1);
        return r;
      }},check));
      assert.equal(calls,before+1);
    });
    await t.test("revocation survives independent reconnect and prevents further requests",async()=>{
      const before=calls;
      await read.$disconnect();
      const reopened=new PrismaClient();
      try { await assert.rejects(()=>readMemoraWithDurableGrant099(config,grant,binding,lookup(reopened))); }
      finally {await reopened.$disconnect();}
      assert.equal(calls,before);
    });
  } finally {
    if(created)await admin.$executeRaw(Prisma.sql`DROP TABLE nexus099_lab_grant`);
    await Promise.all([read.$disconnect(),admin.$disconnect()]);
  }
});
