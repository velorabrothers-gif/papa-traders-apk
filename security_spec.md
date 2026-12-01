# PAPA TRADERS — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Admin Authority Isolation**: Only verified store-owner admins (`isAdmin()`) may create, update, or delete `/storeSettings`, `/categories`, `/products`, or `/admins`, or update order/payment statuses on `/orders`.
2. **No Self-Assigned Roles**: Customers can never write to `/admins` or set `isBlocked: false` back to `false` if blocked, or forge `paymentStatus: 'verified'` / `orderStatus: 'accepted'` when creating an order.
3. **PII Isolation**: `/customers/{customerId}` and `/orders/{orderId}` contain PII (`phone`, `address`, `landmark`, `email`). Read (`get` & `list`) is strictly limited to `customerId == request.auth.uid` or `isAdmin()`.
4. **No Fake Payment Confirmation**: Orders created with `paymentMethod == 'UPI_QR'` MUST start with `paymentStatus == 'pending_verification'` and a non-empty `upiRefNumber` (>= 6 chars). Orders created with `paymentMethod == 'COD'` MUST start with `paymentStatus == 'cod_pending'`.
5. **Temporal & Structural Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`. All document IDs must match `^[a-zA-Z0-9_-]+$`. Every string has strict length bounds, and ghost/shadow fields are rejected via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Product Creation**: Anonymous client attempts `create` on `/products/p1`.
2. **Non-Admin Store Settings Tampering**: Customer attempts `update` on `/storeSettings/main` to set `deliveryCharge: 0` or replace `upiQrImageData`.
3. **Self-Verified UPI Payment**: Customer creates `/orders/o1` with `paymentMethod: 'UPI_QR'` and `paymentStatus: 'verified'`.
4. **Auto-Accepted Order Spoofing**: Customer creates `/orders/o2` with `orderStatus: 'accepted'` or `'delivered'`.
5. **Identity Spoofing on Order**: Customer A creates `/orders/o3` with `customerId: 'victim_uid'`.
6. **Cross-Customer Order Read / Scraping**: Customer A attempts `get` on Customer B's `/orders/o_b` or blanket `list` on `/orders` without `where('customerId', '==', uid)`.
7. **Shadow Ghost Field Injection**: Customer creates `/customers/{uid}` with an extra undocumented field `isAdmin: true` or `role: 'owner'`.
8. **Customer Unblocking Self**: Blocked customer attempts `update` on `/customers/{uid}` changing `isBlocked: false`.
9. **Customer Modifying Order Status**: Customer attempts `update` on `/orders/o1` changing `orderStatus: 'delivered'`.
10. **Admin Spoofing with Unverified Email**: User with `email: 'velorabrothers@gmail.com'` and `email_verified: false` attempts admin write on `/products/p1`.
11. **Oversized Resource Poisoning**: Client attempts `create` on `/orders/bad_id_with_150_chars...` or injects a 500KB string into `customerName`.
12. **Client Timestamp Forgery**: Customer creates `/orders/o4` with backdated `createdAt` not equal to `request.time`.
