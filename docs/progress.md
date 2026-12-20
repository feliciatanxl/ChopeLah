# Progress

| Phase | Status |
| --- | --- |
| 1. Repo setup & design system | Done |
| 2. Branding, mascot, homepage, equipment imagery | Done (SVG renders, not photos) |
| 3. Catalogue, filters, search, equipment detail | Done |
| 4. Borrowing workflow, demo auth, student portal | Done |
| 5. Staff portal & operations | Done |
| 6. Shared logic, notifications, kits, smart availability, condition tracking | Done |
| 7. Responsive, accessibility, performance | Partly verified — see ai-use-log |
| 8. Tests, visual review, docs | Done for this stage |

## Next (outside this frontend stage)

- [ ] Replace or supplement renders with licensed/own photos (`docs/image-sources.md`).
- [ ] Manual screen-reader and keyboard pass; Lighthouse audit.
- [ ] Part 2: DynamoDB tables + Lambda API using `client/src/domain`, switch `VITE_API_MODE=http`.
- [ ] Part 3: Cognito user pool and groups; replace `services/auth.js`.
- [ ] Part 4: EventBridge Scheduler + SNS reminders; City Campus rollout data.
- [ ] Deploy with Amplify Hosting and capture real evidence.
