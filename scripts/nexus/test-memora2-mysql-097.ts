/**
 * NEXUS 097: real Prisma/MySQL reauthorization on an ephemeral CI database.
 * Never run against a deployed database. No application server or remote bridge.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
import {revalidateNexusUser085} from "../../src/lib/nexus-memora2-db-reauth-085";
import {evaluateNexusIdentity083} from "../../src/lib/nexus-memora2-identity-083";
const raw=process.env.DATABASE_URL??"";
assert.equal(process.env.GITHUB_ACTIONS,"true","CI only");
assert.equal(process.env.NEXUS097_ISOLATED,"true","Explicit isolated test required");
assert.match(raw,/^mysql:\/\/nexus097:nexus097_ci_fixture_only@127\.0\.0\.1:[0-9]+\/nexus097$/,"Dedicated loopback CI DB only");
const principal={id:"synthetic_nexus097_user",email:"synthetic097@example.test",role:"OWNER"};
const owner="00000000-0000-4000-8000-000000000001";
const expiry=new Date((Math.floor(Date.now()/1000)+600)*1000).toISOString();
const env={NEXUS_MEMORA2_IDENTITY_APPROVED:"true",NEXUS_MEMORA2_IDENTITY_REVOKED:"false",NEXUS_MEMORA2_APPROVED_NEXUS_USER_ID:principal.id,NEXUS_MEMORA2_APPROVED_NEXUS_EMAIL:principal.email,NEXUS_MEMORA2_APPROVED_MEMORA_OWNER_ID:owner,NEXUS_MEMORA2_ACCESS_GRANT_ID:"grant_synthetic_mysql097",NEXUS_MEMORA2_GRANT_EXPIRES_UTC:expiry};
test("real Prisma/MySQL: account checks and immediate rejection of stale session claims",async t=>{
 const db=new PrismaClient({log:[]});
 const read={user:{findUnique:(args:{where:{id:string};select:{id:true;email:true;role:true}})=>db.user.findUnique(args)}};
 try{
  const count=await db.user.count();assert.equal(count,0,"Expected a new empty database");
  await db.user.create({data:{id:principal.id,email:principal.email,password:await bcrypt.hash("synthetic_097_not_a_real_password",10),role:"OWNER"}});
  await t.test("approved grant and current account",async()=>{
   assert.equal(evaluateNexusIdentity083(env,principal,principal.email).allowed,true);
   assert.deepEqual(await revalidateNexusUser085(read,principal),{allowed:true,reason:"AUTHORIZED"});
  });
  await t.test("role downgrade invalidates previous OWNER claims",async()=>{
   await db.user.update({where:{id:principal.id},data:{role:"STAFF"}});
   assert.equal((await revalidateNexusUser085(read,principal)).reason,"ROLE_REVOKED");
  });
  await t.test("changed email invalidates previous identity",async()=>{
   await db.user.update({where:{id:principal.id},data:{role:"OWNER",email:"changed097@example.test"}});
   assert.equal((await revalidateNexusUser085(read,principal)).reason,"ACCOUNT_CHANGED");
  });
  await t.test("revoked or expired grant denied even when current account matches",async()=>{
   await db.user.update({where:{id:principal.id},data:{email:principal.email}});
   assert.equal((await revalidateNexusUser085(read,principal)).allowed,true);
   assert.equal(evaluateNexusIdentity083({...env,NEXUS_MEMORA2_IDENTITY_REVOKED:"true"},principal,principal.email).reason,"REVOKED");
   assert.equal(evaluateNexusIdentity083(env,principal,principal.email,Date.parse(expiry)).reason,"EXPIRED");
  });
  await t.test("deleted account invalidates previous session",async()=>{
   await db.user.delete({where:{id:principal.id}});
   assert.equal((await revalidateNexusUser085(read,principal)).reason,"ACCOUNT_NOT_FOUND");
  });
  await t.test("missing subject rejected before any SQL call",async()=>{
   let queries=0;
   const counter={user:{findUnique:async(args:{where:{id:string};select:{id:true;email:true;role:true}})=>{queries++;return db.user.findUnique(args)}}};
   assert.equal((await revalidateNexusUser085(counter,null)).reason,"MISSING_SESSION");
   assert.equal(queries,0);
  });
 }finally{await db.$disconnect();}
});
