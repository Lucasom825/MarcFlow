import type { PrivateBinding096 } from "./nexus-memora2-private-transport-096";
import type { GrantCheck099 } from "./nexus-memora2-durable-grant-099";

export type NexusPrivateRuntime100 = Readonly<{binding: PrivateBinding096; check: GrantCheck099}>;

/**
 * The MarcFlow Node runtime does not provide a Worker service binding.
 * An approved integration must explicitly implement this provider.
 * Do not infer a binding from a URL, or substitute public fetch on failure.
 */
export function getNexusPrivateRuntime100(): NexusPrivateRuntime100 | undefined {
  return undefined; // NEXUS100_NO_PROVIDER
}
