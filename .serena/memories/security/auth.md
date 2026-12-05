# Security Auth

- Authorization is server-side. Routes, session codes, client state, `moderatorView`, or UI visibility are never permission proofs.
- Host-only session actions must use `hostProcedure` or equivalent validated server token checks. `session.create` returns the host token; host requests use `x-host-token`.
- Story 2.10 Slices 1–5: `isHostSessionTokenValid` accepts the original host token or a hashed `PAIRED_HOST` token. Pairing admin (`createHostPairingInvite`, approve/reject/revoke/list) requires `originalHostProcedure`. Revoke deletes the token lookup immediately and ends existing host subscriptions via `waitWhileHostTokenValid`; a revoked token cannot regain rights on reconnect. Session code, QR, or invite secret alone never grants host rights; no silent grant. DoD: `load:smoke:host-pairing-security`, `smoke:host-pairing-security`, classroom-30/500 cap load.
- `/session/:code/host` and `/session/:code/present` are UX routes only. Client route guards improve navigation but do not authorize backend mutations/subscriptions.
- Blitzlicht existiert nur in einer Live-Session. `quickFeedback.create` verlangt `sessionCode` und das Session-Host-Token. `x-feedback-host-token` autorisiert nichts mehr; Datensätze mit `sessionBound !== true` antworten `NOT_FOUND`.
- Admin login uses `ADMIN_SECRET` only at login; subsequent admin access must use a TTL-backed admin session token and `adminProcedure`.
- Owner-bound quiz history/analytics access must require `accessProof` or an equivalent ownership model, never a public `quizId` alone.
- Public endpoints should be minimal and purpose-bound; full participant/session views remain host/admin-scoped.
- Never commit secrets, `.env` contents, production credentials, local tokens, or generated operational tokens.

## Verwandte Memories:

- `mem:core`
- `mem:security/dto-stripping`
- `mem:modules/backend`
- `mem:backend/api-router`
- `mem:deployment/core`
- `mem:quality/dod`
