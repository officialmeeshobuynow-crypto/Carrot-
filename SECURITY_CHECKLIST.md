# Carrot Battle Arena - Security Checklist & Audit

## 1. Server Authority & Anti-Cheat
- [x] **No Client-Side Scoring**: Clients only submit launch requests with sequence numbers; the server calculates trajectories, collisions, scores, and win/loss states.
- [x] **Sequence Number Validation**: Monotonically increasing sequence counters reject duplicate or replayed packets (`OUT_OF_ORDER`).
- [x] **Input Rate Limiting**: Anti-spam throttle prevents impossible launch intervals (< 120ms).
- [x] **Rotation Authority**: Soil rotation angle is derived from elapsed server time: $\theta(t) = \theta_0 + \omega \cdot (t - t_0)$.
- [x] **Collision Geometry Validation**: Server evaluates exact radial and Euclidean distance to central collision zone; client visual animations are purely cosmetic views.

## 2. Authentication & Data Protection
- [x] **Password Hashing**: Passwords stored as SHA-256 salted hashes.
- [x] **Non-Monetary Play Coins**: Virtual Play Coins have no monetary cash value, cannot be purchased, deposited, or withdrawn.
- [x] **Atomic Ledger**: All coin adjustments create persistent immutable transaction records in `virtual_wallet_transactions`.
- [x] **RBAC Protected Admin Operations**: Admin endpoints require valid `x-admin-key` header verification.

## 3. WebSocket Resilience
- [x] **Automatic Reconnection**: 15-second grace window with cryptographic `reconnectToken` preserves active match state during temporary network blips.
- [x] **Abandonment Rule**: Graceful resolution if a player permanently disconnects, awarding victory to the remaining active player.
