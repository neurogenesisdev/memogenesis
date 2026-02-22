# Backend Backlog

Items specific to the backend. For product context, see the Product Backlog section in the root PRD.md.

## Pending Deployment
- [ ] Phase 5b billing — SQL migration to production (code complete, tested on staging)

## Planned API Changes
- [ ] `user_guidance` field — add optional string to POST /cards/generate Zod schema, inject into prompt context. See PRD Product Backlog item 2.
- [ ] Duplicate detection context — add optional `existing_cards` field (array of strings or hashes) to POST /cards/generate. Pass to prompt as "do not generate cards for these concepts." See PRD Product Backlog item 3. Consider token budget implications.
- [ ] Rejection visibility — no API change needed. `rejected` and `unsuitable_content` arrays already in generate response. Clients need to surface them.
- [ ] Card count behavior — investigate whether quality gate thresholds need tuning. May require prompt changes, not API changes.

## Planned Endpoints
- [ ] `GET /cards` — paginated card library (web app Phase 2 prerequisite)
- [ ] `DELETE /cards/:id` — soft delete single card
- [ ] `DELETE /cards` — bulk soft delete
- [ ] `POST /cards/generate` waitUntil() persistence to cards table (web app Phase 2)
- [ ] `DELETE /account` — GDPR account deletion cascade (web app Phase 5)
- [ ] `GET /account/export` — GDPR data export (web app Phase 5)

## Future Considerations
- [ ] Structured steering fields: `target_keywords`, `learning_goals`, `exclude_topics` — evaluate after free-text guidance ships
- [ ] Card count / max_cards contract — decide and document expected behavior
