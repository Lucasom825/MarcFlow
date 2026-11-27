import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {createPrivateFetcher096,readMemora2Private096,PRIVATE_ORIGIN_096} from "../../src/lib/nexus-memora2-private-transport-096";
import {payloadNexus084} from "../../src/lib/nexus-memora2-bridge-084";
const config={origin:PRIVATE_ORIGIN_096,secret:"S".repeat(48),ownerEmail:"synthetic@example.test"};
const grant={memoraOwnerId:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",grantId:"grant_synthetic_096"};
const dest=config.origin+"/api/integrations/nexus/readiness";
const report={schema:"MEMORA2_NEXUS_READINESS_V1",source:"MEMORA2_SCOPED_READONLY",generated_at:"2026-11-27T12:00:00.000Z",items:[{id:"m2_"+"a".repeat(30),source:"recorded",status:"PROCESSED",createdAt:"2026-11-27T12:00:00.000Z",pdfVersion:1,hasSavedPdf:true}]};
const json=()=>Response.json(report);
test("official client signs and parses via injected service binding",async()=>{
 let calls=0;
 const result=await readMemora2Private096(config,grant,{fetch:async r=>{
  calls++;assert.equal(r.url,dest);assert.equal(r.method,"GET");assert.equal(r.redirect,"manual");
  assert.equal(r.headers.has("cookie"),false);assert.equal(r.headers.has("authorization"),false);
  assert.equal(r.headers.get("x-memora-nexus-owner"),grant.memoraOwnerId);
  assert.equal(r.headers.get("x-memora-nexus-grant"),grant.grantId);
  const ts=r.headers.get("x-memora-nexus-timestamp")!,nonce=r.headers.get("x-memora-nexus-nonce")!;
  assert.equal(r.headers.get("x-memora-nexus-signature"),createHmac("sha256",config.secret).update(payloadNexus084(ts,nonce,grant)).digest("hex"));
  return json();
 }});
 assert.equal(calls,1);assert.equal(result.writes_performed,0);assert.equal(result.items[0].readiness,"PDF_PRESENT_NOT_VALIDATED");
});
test("absent binding or wrong origin fail closed",async()=>{
 await assert.rejects(()=>readMemora2Private096(config,grant,undefined),/privado/);
 let calls=0;await assert.rejects(()=>readMemora2Private096({...config,origin:"https://example.test"},grant,{fetch:async()=>{calls++;return json()}}),/privado/);
 assert.equal(calls,0);
});
test("no alternate destination, methods, body or unsigned requests",async()=>{
 let calls=0;const f=createPrivateFetcher096({fetch:async()=>{calls++;return json()}});
 const init={method:"GET",redirect:"error",credentials:"omit"} as const;
 for(const [url,options] of [[dest+"?x=1",init],[dest+"/extra",init],["https://example.test",init],[dest,{...init,method:"POST"}],[dest,{...init,body:"x"}],[dest,init]] as const)await assert.rejects(()=>f(url,options),/privado/);
 assert.equal(calls,0);
});
test("cookie and Authorization cannot cross private boundary",async()=>{
 let calls=0;const f=createPrivateFetcher096({fetch:async()=>{calls++;return json()}});
 const headers=Object.fromEntries(["accept","x-memora-nexus-protocol","x-memora-nexus-client","x-memora-nexus-timestamp","x-memora-nexus-nonce","x-memora-nexus-owner","x-memora-nexus-grant","x-memora-nexus-signature"].map(k=>[k,"2"]));
 for(const key of ["cookie","authorization"])await assert.rejects(()=>f(dest,{method:"GET",redirect:"error",credentials:"omit",headers:{...headers,[key]:"synthetic"}}),/privado/);
 assert.equal(calls,0);
});
test("redirect and remote rejection are not retried through public fetch",async()=>{
 let calls=0;
 for(const status of [302,404,503]){
  await assert.rejects(()=>readMemora2Private096(config,grant,{fetch:async()=>{calls++;return new Response(null,{status,headers:{location:"https://example.test"}})}}));
 }
 assert.equal(calls,3);
});
