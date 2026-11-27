# NEXUS 097 — real isolated MySQL account checks

Use a standard public-repository GitHub-hosted runner and disposable MySQL service. The existing application Prisma schema is applied only to a fresh loopback database named nexus097. No source schema changes, real database credentials, external application secrets, deployment or remote Memora call. The test uses the existing reauthorization and grant modules and an explicitly synthetic account.

This proves current-account verification against actual Prisma/MySQL, not NextAuth HTTP login, JWT issuance, persistent grant revocation or an end-to-end application. Grant revocation is still an environment flag. The production integration remains disabled.

GitHub standard public-repository runner billing: https://docs.github.com/en/actions/reference/runners/github-hosted-runners
