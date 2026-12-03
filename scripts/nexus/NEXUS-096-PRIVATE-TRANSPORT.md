# NEXUS 096 — private transport boundary

The existing HMAC v2 client is reused through an injected, restricted service binding, with a fixed logical origin, exact GET path, header allowlist, no redirect and no public fetch fallback. This is an isolated module and tests, not a deployed app or route change.

The current application runs a custom Node server with Socket.IO, Prisma/MySQL and WhatsApp/scheduler initialization. Do not assume the entire app can be deployed as a Worker. A future isolated runtime must verify MySQL connectivity, real session identity and persistent revocation before calling the private client. No database migration, public relay, credentials, configuration activation or production deployment is authorized by this commit.

Acceptance: run the five local adapter tests, then integrate the module into an isolated runtime with an actual private service binding. A separate synthetic-only authorization is required for a positive remote read. Production remains NO-GO.

Reference: https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/
