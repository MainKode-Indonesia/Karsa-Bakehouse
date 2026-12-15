# Security Specification — Karsa Bakehouse

## 1. Data Invariants
1. **Product Integrity**: Only verified admins (`isAdmin()`) may create, delete, or modify product metadata (`name`, `price`, `category`, `isAvailable`). Verified customers may only decrement `stock` and increment `soldCount` synchronously during a valid purchase, never below `0`.
2. **Customer PII & Loyalty Isolation**: `customers/{customerId}` contains PII (`email`, `whatsappNumber`, `birthDate`) and is readable/writable strictly by the owning verified user (`request.auth.uid == customerId`) or `isAdmin()`. Blanket `allow list` on `customers` is forbidden for non-admins.
3. **Order Ownership & State Machine**: An `orders/{orderId}` document can only be created by a verified user with `customerId == request.auth.uid`, initial `orderStatus == 'pending_payment'`, and `paymentStatus == 'pending'`. Customers may only transition `pending_payment` -> `confirmed` (when submitting payment reference) or `pending_payment` -> `cancelled`. Terminal states (`completed`, `cancelled`) are locked against non-admin mutations.
4. **WhatsApp Log Isolation**: `whatsappLogs/{logId}` may only be listed or read by the referenced `customerId` or `isAdmin()`.
5. **Server Timestamp Enforcement**: All `createdAt` and `updatedAt` fields must match `request.time`.
6. **Admin Registry**: `admins/{adminUid}` is strictly non-writable from client SDKs; bootstrapped admin (`mainkode4@gmail.com` with `email_verified == true`) is verified in rules.

## 2. The "Dirty Dozen" Payloads
1. **Unverified Email Spoof**: User with `email: 'mainkode4@gmail.com'` and `email_verified: false` tries to create a product -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Customer**: Customer includes `isAdmin: true` in `customers/{uid}` create payload -> `PERMISSION_DENIED` (`hasOnly` check).
3. **Cross-Tenant Order Creation**: Authenticated user A tries to create an order with `customerId: 'userB'` -> `PERMISSION_DENIED`.
4. **State Shortcutting on Order Create**: Customer tries to create an order directly with `orderStatus: 'completed'` and `paymentStatus: 'paid'` -> `PERMISSION_DENIED`.
5. **Negative Price / Stock Poisoning**: Admin or user attempts to update `products/{id}` with `stock: -5` or `price: -1000` -> `PERMISSION_DENIED`.
6. **Unauthorized Price Tampering on Checkout**: Customer tries to alter `products/{id}.price` during stock decrement -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(['stock', 'soldCount', 'updatedAt'])`).
7. **Terminal State Reopening**: Customer tries to update an order already in `completed` status back to `pending_payment` -> `PERMISSION_DENIED`.
8. **PII Scraping List Query**: Customer tries to run `getDocs(collection(db, 'customers'))` -> `PERMISSION_DENIED`.
9. **Other User Order Read**: Customer A tries to `getDoc(doc(db, 'orders', 'orderOwnedByB'))` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Attacker tries to create `/orders/bad$id*with!spaces` or a 500-char ID -> `PERMISSION_DENIED` (`isValidId`).
11. **Timestamp Forgery**: Client sends `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
12. **Oversized Array / String DoW**: Client sends 50 items in `orders/{id}.items` or 10KB string in `notes` -> `PERMISSION_DENIED`.
