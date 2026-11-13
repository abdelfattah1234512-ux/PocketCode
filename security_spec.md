# PocketCode Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Unmatched collections or paths (including `/test/*`) are denied read/write by default.
2. **Strict Ownership & Email Verification**: Only authenticated users with `request.auth.token.email_verified == true` and `request.auth.uid == userId` may read or write any document under `/users/{userId}`.
3. **PII Isolation**: User email addresses exist ONLY inside `/users/{userId}`, readable and writable exclusively by the owning user. No blanket `isSignedIn()` reads or lists exist anywhere.
4. **Master Gate Relational Integrity**:
   - `/users/{userId}/learning/{progressId}` and `/users/{userId}/projects/{projectId}` require parent `/users/{userId}` ownership (`exists` or `existsAfter` in atomic batch writes).
   - `/users/{userId}/projects/{projectId}/files/{fileId}` requires parent `/users/{userId}/projects/{projectId}` to belong to `uid == request.auth.uid` (verified via `get` or `getAfter`).
5. **Immutable Identity & Timestamps**:
   - `uid`, `id`, `projectId`, and `createdAt` cannot change after creation.
   - `createdAt == request.time` on create; `updatedAt == request.time` on update.
6. **Bounded Payloads**: Every string (`<= 400000` for file `content`, `<= 128` for IDs, `<= 512` for `path`) and array (`completedIds.size() <= 200`) has hard size limits.

## 2. "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-User Read (`get`)**: Authenticated user B reads `/users/userA`.
2. **Cross-User List (`list`)**: Authenticated user B lists `/users/userA/projects`.
3. **Spoofed Owner Create**: Authenticated user B writes `/users/userB/projects/p1` with `uid: "userA"`.
4. **Unverified Email Write**: User with `email_verified: false` creates `/users/userB`.
5. **Shadow / Ghost Field Injection**: User creates `/users/userB` with extra field `isAdmin: true`.
6. **Mismatched Project ID Poisoning**: Creating `/users/userB/projects/proj1` with document field `id: "proj2"`.
7. **Malicious Path Variable (`isValidId`)**: Creating project with ID `../admin/hack` or 200-char string.
8. **Client-Forged Timestamp**: Creating project with `createdAt: Timestamp(2020-01-01)` instead of server `request.time`.
9. **Immutable Field Tampering**: Updating existing file to change `uid` or `projectId` or `createdAt`.
10. **Denial-of-Wallet String Poisoning**: Updating file `content` with a string exceeding 400,000 characters or `name` > 160 chars.
11. **Unbounded Array Injection**: Updating `/users/userB/learning/progress` with `completedIds` array of 201 items or non-string first element.
12. **Orphaned File Write**: Creating `/users/userB/projects/nonexistent/files/f1` when parent project document does not exist.
