# Subscription plans

Limits and prices live in one place: `apps/api/src/services/plans.ts`. The public page and the console read them from the API.

| | Free | Pro | Business |
|---|---|---|---|
| Price | 0 | ฿299/month, ฿2,990/year | ฿799/month, ฿7,990/year |
| Properties / rooms | 1 / 10 | 3 / 60 | 15 / 500 |
| Managers and staff | 1 | 5 | 30 |
| LINE messages per month | 30 | 500 | 3,000 |
| Bill many rooms at once, CSV export | no | yes | yes |

- A plan belongs to an organization. One LINE account may own one Free organization.
- Limits are checked on the server inside the same transaction as the write, under a lock on the organization, so parallel requests cannot pass them. Refusals answer HTTP 402 with `PLAN_LIMIT_*` or `PLAN_FEATURE_*`.
- Being over a limit never hides or deletes data and never stops single-room billing or tenants. Only adding more is refused.
- An expired plan keeps working 3 days, then Free limits apply. This is computed when read, so no scheduled job is needed.
- Changing plan converts the unused days by price. Renewing adds to the end date.
- Payment: the owner sends a request, pays by PromptPay and enters the reference. A SUPER_ADMIN approves **after seeing the money in the bank**. The system does not check with the bank. Every step is in the audit log.
- Organizations that existed before migration 0026 received Business without expiry (`GRANDFATHERED`).

Tests: `apps/api/tests/plans.test.ts`, `apps/api/scripts/smoke-subscriptions.ts` (real PostgreSQL, races), `tests/e2e/subscription.spec.ts`.
