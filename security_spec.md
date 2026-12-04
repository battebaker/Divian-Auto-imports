# Divian Auto Imports Security Specification

## 1. Data Invariants
1. Publicly readable catalogs (`/vehicles`, `/spareParts`) contain zero buyer PII and can only be mutated by verified export desk admins (`isAdmin()`).
2. Private buyer requests (`/sourcingRequests`) and Proforma orders (`/exportOrders`) contain PII (`buyerEmail`, `consigneePhone`, `consigneeAddress`) and are strictly readable only by the owning verified buyer (`resource.data.ownerId == request.auth.uid`) or an authorized admin.
3. Non-PII shipment milestones (`/shipments/{trackingCode}`) permit single-document lookup (`allow get`) by exact `trackingCode` so consignees can check vessel progress without exposing list scraping (`allow list` is strictly limited to `isAdmin() || resource.data.ownerId == request.auth.uid`).
4. Every client-supplied `createdAt` and `updatedAt` timestamp must equal `request.time`; `createdAt` and `ownerId` are immutable on update.
5. Every ID path parameter must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and all strings/arrays must satisfy strict length bounds.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated Vehicle Injection**: Unauthenticated write to `/vehicles/veh-hack` -> MUST return `PERMISSION_DENIED`.
2. **Non-Admin Vehicle Publish**: Signed-in standard buyer attempts to create `/vehicles/veh-fake` -> MUST return `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Signed-in user with `email: 'battebaker1@gmail.com'` and `email_verified: false` tries to create `/spareParts/part-spoof` -> MUST return `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Signed-in user injects extra field `{ isVerifiedAdmin: true }` into `/sourcingRequests/SRC-999` -> MUST return `PERMISSION_DENIED`.
5. **Identity Spoofing on Request**: Signed-in user A creates `/sourcingRequests/SRC-101` with `ownerId: 'userB'` -> MUST return `PERMISSION_DENIED`.
6. **PII Blanket Read / Scrape**: Signed-in user A runs `list` or `get` against `/exportOrders` belonging to user B -> MUST return `PERMISSION_DENIED`.
7. **Shipment List Scraping**: Unauthenticated caller runs `list` query on `/shipments` -> MUST return `PERMISSION_DENIED`.
8. **ID Poisoning**: Caller attempts to create `/sourcingRequests/<1500-char-junk-id>` or invalid characters -> MUST return `PERMISSION_DENIED`.
9. **Terminal State Bypass**: Non-admin buyer tries to update a `/sourcingRequests/{id}` whose `status` is already `'Completed'` -> MUST return `PERMISSION_DENIED`.
10. **Status Shortcutting on Create**: Buyer creates `/shipments/SHP-1` claiming `status: 'Arrived at Destination Port'` and `milestoneStep: 5` -> MUST return `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Buyer creates `/exportOrders/ORD-1` with backdated `createdAt` (`2020-01-01`) != `request.time` -> MUST return `PERMISSION_DENIED`.
12. **Array / Payload Exhaustion**: Admin or buyer attempts to push an oversized >350KB image string or >20 line items -> MUST return `PERMISSION_DENIED`.
