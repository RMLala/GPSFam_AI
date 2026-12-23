# Security Specification — GPSFamily

## 1. Data Invariants
1. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info` and are only readable/writable by the owning authenticated user.
2. **Circle Membership Gate**: No user can read, list, create, or modify circle details, members, safe zones, or events unless `/circles/{circleId}/members/{request.auth.uid}` exists.
3. **Invite-Capability Join**: Joining a circle as a `'member'` requires providing a valid `joinCode` whose document exists in `/circleInvites/{joinCode}` and points to the exact `circleId`.
4. **No Open List Queries**: `list` is explicitly denied on `/users`, `/circles`, and `/circleInvites`. Users discover their circles via `/users/{uid}/memberships`.
5. **Immutable Identity & Timestamps**: `uid`, `ownerId`, `createdBy`, `actorUid`, `createdAt`, `joinedAt`, and `id` cannot be modified after creation. All timestamps enforce `request.time`.
6. **Own Location Only**: Only the member matching `memberUid == request.auth.uid` can update their own GPS coordinates (`lat`, `lng`), sharing consent (`sharingEnabled`), battery level, or status message.
7. **Terminal Event Resolution**: Once a family alert (`sos`, `zone_enter`, `zone_exit`) has `resolved == true`, no further updates are permitted.
8. **Strict Key & Size Bounds**: Every write validates `hasAll` + `hasOnly` (or `affectedKeys().hasOnly` on updates), numeric coordinate bounds (`-90..90`, `-180..180`), zone radius bounds (`50..5000`), and string `.size()` limits.

## 2. Dirty Dozen Payloads (Must All Be Denied)
1. Unauthenticated read on `/circles/c1/members/u1` -> DENIED
2. Non-member reading `/circles/c1/places` -> DENIED
3. Reading another user's PII `/users/victim/private/info` -> DENIED
4. Listing `/circleInvites` to scrape invite codes -> DENIED
5. Joining `/circles/c1/members/attacker` with fake `joinCode: "WRONG1"` -> DENIED
6. Self-escalating role to `'owner'` when joining via invite code -> DENIED
7. Spoofing another member's GPS coordinates in `/circles/c1/members/victim` -> DENIED
8. Injecting a shadow field `{ isAdmin: true }` into `/users/u1` -> DENIED
9. Forging `createdAt` with a past client timestamp in `/circles/c1/events/e1` -> DENIED
10. Creating a SafeZone with `radiusMeters: 999999` or `lat: 200` -> DENIED
11. Re-opening a resolved SOS event (`resolved: false` after `resolved: true`) -> DENIED
12. Poisoning document ID with a 200-char string containing special chars -> DENIED
