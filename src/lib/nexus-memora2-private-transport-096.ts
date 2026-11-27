/**
 * NEXUS 096 — narrowly scoped private transport for the existing HMAC v2 client.
 * Intended for an explicitly injected Worker service binding. Not a public relay,
 * not an activation, and not an adapter for the existing Node HTTP server.
 */
import {Bridge078Error,type NexusMemoraBridgeConfig078} from "./nexus-memora2-bridge-078";
import {readMemora2Bridge084,type BoundGrant084} from "./nexus-memora2-bridge-084";
export const PRIVATE_ORIGIN_096="https://memora-bridge.internal";
const DEST=PRIVATE_ORIGIN_096+"/api/integrations/nexus/readiness";
const allowed=["accept","x-memora-nexus-protocol","x-memora-nexus-client","x-memora-nexus-timestamp","x-memora-nexus-nonce","x-memora-nexus-owner","x-memora-nexus-grant","x-memora-nexus-signature"];
export type PrivateBinding096=Readonly<{fetch(request:Request):Promise<Response>}>;
const deny=()=>new Bridge078Error("PRIVATE_TRANSPORT_DENIED","Transporte privado indisponível.");
/** The URL is an internal routing identifier only, never resolved through DNS. */
export function createPrivateFetcher096(binding:PrivateBinding096|undefined):typeof fetch{
 return async(input,init)=>{
  if(!binding||typeof binding.fetch!=="function"||typeof input!=="string"||input!==DEST||
    init?.method!=="GET"||init.body!=null||init.redirect!=="error"||init.credentials!=="omit")throw deny();
  const headers=new Headers(init.headers);
  if([...headers.keys()].some(key=>!allowed.includes(key))||
    allowed.some(key=>!headers.has(key))||headers.get("x-memora-nexus-protocol")!=="2")throw deny();
  if(init.signal?.aborted)throw deny();
  const request=new Request(DEST,{method:"GET",headers,redirect:"manual",signal:init.signal});
  // No global fetch fallback, even if the binding is missing or throws.
  const response=await binding.fetch(request);
  if(response.status>=300&&response.status<400){await response.body?.cancel();throw deny();}
  return response;
 };
}
export async function readMemora2Private096(config:NexusMemoraBridgeConfig078,grant:BoundGrant084,binding:PrivateBinding096|undefined){
 if(config.origin!==PRIVATE_ORIGIN_096||!binding)throw deny();
 return readMemora2Bridge084(config,grant,createPrivateFetcher096(binding));
}
