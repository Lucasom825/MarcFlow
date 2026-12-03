import type { NexusOwnerGrant083 } from "./nexus-memora2-identity-083";
import { Bridge078Error, type NexusMemoraBridgeConfig078 } from "./nexus-memora2-bridge-078";
import { readMemora2Private096, PRIVATE_ORIGIN_096, type PrivateBinding096 } from "./nexus-memora2-private-transport-096";

type Grant099 = Readonly<Omit<NexusOwnerGrant083, "nexusEmail">>;
export type GrantCheck099 = (grant: Grant099, now: Date) => Promise<boolean>;
const unavailable = () => new Bridge078Error("PRIVATE_TRANSPORT_DENIED","Consulta privada indisponível.");

async function assertCurrent(check: GrantCheck099, grant: Grant099, now: number) {
  let active = false;
  try { active = Number.isFinite(now) && Number.isFinite(grant.expiresAt) &&
    now < grant.expiresAt && await check(grant, new Date(now)); }
  catch { throw unavailable(); }
  if (active !== true) throw unavailable();
}

/**
 * Composes the authorized read with an explicitly provided private runtime binding
 * and a fresh durable grant lookup. Caller must already have revalidated the user.
 * This module has no deployment binding, public fetch, env adapter, or write method.
 */
export async function readMemoraWithDurableGrant099(
  config: NexusMemoraBridgeConfig078,
  input: Grant099,
  binding: PrivateBinding096 | undefined,
  check: GrantCheck099 | undefined,
  now: () => number = Date.now,
) {
  if (!binding || typeof binding.fetch !== "function" || !check || config.origin !== PRIVATE_ORIGIN_096)
    throw unavailable();
  const grant: Grant099 = Object.freeze({
    nexusUserId: input.nexusUserId,
    memoraOwnerId: input.memoraOwnerId,
    grantId: input.grantId,
    expiresAt: input.expiresAt,
  });
  await assertCurrent(check, grant, now());
  const data = await readMemora2Private096(config, {
    memoraOwnerId: grant.memoraOwnerId, grantId: grant.grantId,
  }, binding);
  await assertCurrent(check, grant, now());
  return data;
}
