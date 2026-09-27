# SmartDock Administrator Dashboard

React + Vite web dashboard for **SmartDock**, the IoT-enabled RFID-based equipment
management system by team NullPoint (Eldroid). This is the *administrator / staff*
side described in the Functional Requirements Specification; the borrower app is
a separate Android project synchronized through Firebase only.

Both clients share one Firebase project (`eldroid-nullpoint`) and Firestore
collections: `users`, `equipment`, `transactions`, `notifications`, plus admin
contracts `rfidCards`, `appConfig/borrowingPolicy`, `extensionRequests`, and
`adminActions`. Timestamps remain epoch-millisecond numbers.

## What the admin can do

| Page | Data | Actions |
|---|---|---|
| **Dashboard** | Stat tiles, Firestore connection freshness, live box grid | Seed the 10 sample boxes when the tower is empty |
| **Equipment** | Every box with status / borrower / due time; search & filters | Add, edit, delete boxes and photos; **Force return** (clears the loan, logs a `return`, notifies the borrower) |
| **Borrowers** | Account lifecycle, RFID status, current loans and history | Review pending accounts; approve/reject/suspend; assign, replace, disable, or mark RFID lost; edit profile; flag/unflag |
| **Extension requests** | Pending and reviewed borrower requests | Record reasoned approve/reject decisions for backend processing |
| **Borrowing policy** | Hours, closures, loan limits, grace and extension policy | Edit centrally stored policy with an audit reason |
| **History** | `transactions` log, newest first; filters by type / borrower / box / date; latest admin override audit | **Export CSV** of the filtered transaction rows |
| **Alerts** | Overdue loans (escalated after a 1 h grace period), unauthorized-removal alerts (FR-04), escalation log | **Send reminder**, **Escalate & flag**, **Mark returned**, **Log an alert** |

Overdue is derived exactly like the app: `status == "borrowed" && now > dueAt`.
Loans last 24 h; "Due soon" is the last hour.

## Account / RFID extension boundary

The Web Admin now writes these contracts:

- `users/{uid}.accountStatus`: `REGISTERED_PENDING_VERIFICATION`,
  `APPROVED_NO_RFID`, `ACTIVE`, `REJECTED`, `SUSPENDED`, `RFID_LOST`, or
  `RFID_DISABLED`.
- `rfidCards/{NORMALIZED_UID}`: the unique card-to-borrower mapping, card status,
  and assignment/replacement history. Reusing an active UID for another borrower
  is rejected transactionally.
- `appConfig/borrowingPolicy`: timezone, allowed days, opening/borrow/return
  cutoffs, closures, duration and concurrency limits, grace period, and extension
  settings.
- `extensionRequests/{requestId}`: Android-compatible borrower fields are `uid`,
  `status: "pending"`, `requestedMinutes`, `requestedAt`, and `reason`. Include
  `equipmentId` and `currentDueAt` when available so the admin can validate the
  exact active loan; the admin can resolve a missing equipment ID only when that
  borrower has exactly one active loan. Admin decisions use lowercase `status`
  (`approved`/`rejected`) with `decisionReason`, `reviewedBy`, and `reviewedAt`.
  A decision does not itself mutate `equipment.dueAt`.
- `adminActions/{actionId}`: immutable audit entries for account state, RFID,
  restriction, policy, extension, and manual-return changes.

Legacy user documents without `accountStatus` remain `ACTIVE` when they already
have an RFID UID. Profiles without a card/status appear in the pending review
queue. Firestore rules prevent borrower clients from self-approving or assigning
their own RFID. New registration should explicitly write
`accountStatus: REGISTERED_PENDING_VERIFICATION`; that Android/backend rollout is
outside this web-only implementation.

RFID assignment here is a staff-confirmed UID entry. The physical enrollment
reader / controlled enrollment mode is not present in this web project, so staff
must verify the UID through the approved trusted process before entering it.
The current Android profile editor still exposes RFID editing; the shared rules
deny borrower-side RFID changes so cards remain admin-issued. Remove that mobile
editing control in the Android project before expecting RFID edits there to work.

Policy values and extension decisions are stored centrally, but this project has
no Cloud Functions/backend service or tower firmware to enforce them. The Android
and tower/backend components must read this policy, create extension requests
using the documented fields, enforce account/RFID eligibility, calculate due
times, and apply approved extension decisions. Until that integration is done,
these web controls are administrative records, not authoritative borrowing
authorization.

## Failure specification: current web coverage and backend dependencies

The shell distinguishes browser offline, cached Firestore snapshots, listener
errors, and server-confirmed Firestore updates. It records the last successful
snapshot time in this browser and labels stale data; this is **cloud/client
connectivity only**, not proof that the physical tower is online.

Manual administrator returns require a reason. The equipment transition,
borrower transaction, borrower notification, and immutable `adminActions` record
are committed together. The History page exposes the administrator, target,
reason, timestamp, and before/after status. Only admins can read/create these
audit records; rules reject update and delete.

The current Firebase data model has no tower-health, sensor-health, sync-queue,
device-restart, or reconciliation-incident collection/fields. The web app
therefore cannot truthfully show tower offline state, RFID/I2C/sensor faults,
pending offline events, wrong-box placement, ambiguous events, or post-outage
mismatches yet. Firmware/backend must publish an authenticated, versioned
contract for tower identity, component health, last communication time, event
IDs/order, sync state, and unresolved incident evidence before those admin
views can be implemented safely.

One security boundary also needs a system-level decision: current Firestore
rules permit authenticated borrowers to perform validated borrow/return
equipment transitions directly. That matches the present Android prototype,
but does not meet the specification's stronger requirement that physical
transitions originate from a trusted tower/backend. Changing it from the web
project alone would break the borrower app; it requires a coordinated backend
and firmware authorization change.

## 1. Install & run

Requires Node.js 18+ (tested on Node 24).

```powershell
npm install
npm run dev        # http://localhost:5173
npm run build      # production bundle in dist/
npm run preview    # serve the production bundle locally
```

The Firebase web config for `eldroid-nullpoint` is already in `src/firebase.js`.

## 2. Publish the security rules (required once)

The Android app's original rules only let borrowers see their own data, so the
dashboard needs the extended rules in **`firestore.rules`** (this folder):

1. Firebase Console → **Firestore Database → Rules**.
2. Replace the entire rules text with the contents of `firestore.rules`.
3. **Publish**.

Borrower access stays scoped to borrower-owned records; admin branches allow
the dashboard to manage shared records. Publish the updated rules to enable the
`rfidCards`, `appConfig`, `extensionRequests`, and `adminActions` contracts. Only
admins can edit policy/card data and review requests; admin audit records are
immutable.

### Equipment photos without Storage

The dashboard compresses each selected image to a WebP of at most 200 KiB and
saves it as `imageData` directly on `equipment/{boxId}` in Firestore. This avoids
Firebase Storage and does not require upgrading to Blaze. Both apps display the
uploaded photo; otherwise they use their bundled fallback image. The Android app
must be rebuilt and distributed once to add support for `imageData`.

No separate Firebase service setup is needed. Publish the root `firestore.rules`
so admins can edit equipment and the borrower app's loan transitions preserve the
image field. The rule rejects image data over 300,000 characters to leave room
under Firestore's 1 MiB document limit.

Keep in mind that the image is returned whenever an equipment document is read,
including live updates. This is suitable for a small demo catalog, but increases
Firestore data transfer; use small photos and monitor your Firestore usage. Do
not add Storage rules or create a Storage bucket for this approach.

## 3. Create an administrator account

1. Firebase Console → **Authentication → Users → Add user** (e-mail + password),
   or use an existing account. Copy its **User UID**.
2. **Firestore Database → Start collection** → collection id `admins` →
   document id = *the UID* → add any field (e.g. `createdAt` = current time in
   ms) → Save.
3. Sign in on the dashboard. Accounts without an `admins/{uid}` document see a
   "not an administrator" screen that shows the UID to copy.

## 4. Verify end-to-end

- Sign in with a non-admin account → rejected; with the admin → Dashboard.
- Borrow an item in the Android app → the box flips to *Borrowed* on the web
  instantly; return it → flips back.
- **Force return** on the web → the phone shows the box available again, the
  borrower's inbox gets a "Returned …" entry, History shows the `return` row and
  administrator audit entry with the required reason.
- Approve a pending borrower, assign a verified RFID UID, then confirm the
  `accountStatus`, `rfidCards` mapping, and audit entry in Firestore.
- Save policy and review a test extension request; verify audit entries and
  confirm the backend/tower integration is deployed before relying on policy
  enforcement or changed due times.
- **Send reminder** on an overdue loan → the phone's Notifications screen shows
  "Overdue: …". The second click reports the reminder was already sent (same
  deterministic id the phone uses, so a loan is only reminded once).
- **Export CSV** downloads the filtered history.

## 5. Deploy (optional)

`npm run build` and host `dist/` anywhere static (Firebase Hosting, Netlify,
Vercel, GitHub Pages). The router uses clean URLs, so configure the host to
rewrite all paths to `index.html`. Add the hosting domain under Firebase Console
→ Authentication → Settings → **Authorized domains**.

## Project layout

```
firestore.rules            security rules (borrower + admin)
index.html                 Vite entry
src/firebase.js            Firebase app / auth / firestore
src/utils/loan.js          port of the app's LoanPolicy + TimeFormat (document shapes, due logic)
src/utils/equipmentImages  local photo fallback lookup by name/category
src/utils/validators.js    RFID UID validation, categories, box ids
src/hooks/useData.js       live listeners for equipment / users / transactions / notifications / requests / audit
src/services/*.js          Firestore writes, admin workflows and audits
src/context/               AuthProvider (admins/{uid} check) and toasts
src/components/            layout (sidebar/topbar), UI primitives, feature components
src/pages/                 Login, Dashboard, Equipment, Borrowers, History, Alerts, Extensions, Policy
public/equipment/*.jpg     local fallback item photos
```

## Notes

- Admin fields added to `users/{uid}`: `flagged` (bool), `flagReason` (string),
  `flaggedAt` (ms). The Android app ignores unknown fields.
- Escalation writes `transactions/overdue_{boxId}_{borrowedAt}` (type `overdue`);
  manual alerts write `type: "alert"` rows with an optional `note`.
- The dashboard is light-theme only, using the app's palette
  (`#16362B` dark green, `#3E8E5A` green, `#DCEFE2` light green, amber/red
  status tones) and the same flat, bordered, rounded card style.
