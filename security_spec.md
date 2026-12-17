# Security Specification: Prayer & Family Accountability App

## 1. Data Invariants
1. **Identity Integrity**: A user can only create or modify their own `/users/{uid}` profile, `/users/{uid}/private/info`, `/users/{uid}/prayerLogs/{logId}`, and their own `/families/{familyId}/prayerLogs/{logId}` where `uid == request.auth.uid`.
2. **PII Isolation**: User email is strictly isolated to `/users/{uid}/private/info`, readable/writable ONLY by the owner (`request.auth.uid == uid`).
3. **Master Gate**: Access to `/families/{familyId}/members` and `/families/{familyId}/prayerLogs` requires active membership verified via `exists(/databases/$(database)/documents/families/$(familyId)/members/$(request.auth.uid))`.
4. **No Family Enumeration**: `families` collection forbids `list` queries so users cannot scrape invite codes. Only exact `get` by code (`familyId`) is allowed for signed-in users.
5. **Strict Schema & Key Whitelisting**: Every create validates `hasAll` + `hasOnly`, string `.size()` limits, numeric bounds (`lat`, `lng`, `respondedAtMs`), enum validation (`mode`, `prayerKey`, `optionId`, `role`), and server timestamps (`request.time`). Every update uses `affectedKeys().hasOnly(...)` and verifies immutable fields.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field on User Create**: `{ uid: "u1", displayName: "Ali", ..., isAdmin: true }` -> Rejected by `hasOnly(...)`.
2. **Spoofed UID on Personal Log**: Writing to `/users/victim/prayerLogs/2026-12-17_fajr` as attacker -> Rejected by `isOwner(uid)`.
3. **Email Spoofing / Unverified Auth**: Authenticated token with `email_verified: false` -> Rejected by `isVerifiedUser()`.
4. **Family Scrape via List Query**: `getDocs(collection(db, 'families'))` -> Rejected by `allow list: if false;`.
5. **Non-Member Reading Family Logs**: Non-member querying `/families/FAM123/prayerLogs` -> Rejected by `isFamilyMember(familyId)`.
6. **Impersonating Family Member Log**: Member A writing a log inside `/families/FAM123/prayerLogs` with `uid: "memberB"` -> Rejected by `incoming().uid == request.auth.uid`.
7. **Self-Promoting Role in Family**: Regular member updating `/families/FAM123/members/{uid}` to set `role: "owner"` -> Rejected by `affectedKeys().hasOnly(['displayName', 'updatedAt'])`.
8. **1MB Resource Poisoning in ID**: Creating `/families/<10KB string>` -> Rejected by `isValidId(familyId)`.
9. **Invalid Prayer Option Enum**: Setting `optionId: "hacked_option"` -> Rejected by `optionId in [...]`.
10. **Client Timestamp Forgery**: Setting `createdAt` to a past timestamp instead of `request.time` -> Rejected by `incoming().createdAt == request.time`.
11. **Mutating Immutable DateKey/PrayerKey on Update**: Updating a Fajr log's `prayerKey` to `dhuhr` -> Rejected by `affectedKeys().hasOnly(...)` and immutability check.
12. **Reading Another User's Private Email**: Calling `getDoc` on `/users/otherUid/private/info` -> Rejected by `isOwner(uid)`.
