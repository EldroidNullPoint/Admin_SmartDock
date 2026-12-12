# SmartDock Administrator Dashboard

React + Vite web dashboard for **SmartDock**, the IoT-enabled RFID-based equipment
management system by team NullPoint (Eldroid). This is the *administrator / staff*
side described in the Functional Requirements Specification; the borrower app is
a separate Android project synchronized through Firebase only.

Both clients share one Firebase project (`eldroid-nullpoint`) and Firestore
collections: `users`, `equipment`, `transactions`, `notifications`, plus admin
contracts `rfidCards`, `appConfig/borrowingPolicy`, `extensionRequests`,
`adminActions`, `devices`, and `incidentReviews`. Timestamps remain
epoch-millisecond numbers.

### Canonical data model

Doc 02 describes a separate `boxes` collection. This dashboard keeps the
existing `equipment/{box_NN}` document as the canonical physical box so the
Android app and current security rules keep working; the mapping is:

| Doc 02 `boxes/{boxId}` | This app |
|---|---|
| `boxNumber` | `equipment.boxNumber` |
| `occupied` | derived from `equipment.status` (borrowed = empty) and the tower sensor event |
| `equipmentId` | the document id itself (`box_NN`) |
| `deviceId` | `equipment.deviceId` |
| `lastUpdatedAt` | `equipment.lastUpdatedAt` |
| `connectionStatus` | `devices/{deviceId}.lastSeenAt` compared with `DEVICE_OFFLINE_AFTER_MINUTES` |

Tower heartbeats live in `devices/{deviceId}`. Incident reviews live in
`incidentReviews/{kind}_{sourceId}` so the append-only `transactions` and
`cameraEvents` records are never rewritten. When the tower prints an `EVENT ID`
and the camera service stores it as `transactionEventId`, the dashboard shows the
tower alert and its photo as one incident.

This web client is deliberately **admin-only**. The borrower/staff self-service
experience from doc 04 remains in the Android app; the dashboard does not expose
borrower write actions. When `docs/02` and this dashboard differ, the table above
is the authoritative mapping.

## What the admin can do

| Page | Data | Actions |
|---|---|---|
| **Dashboard** | Stat tiles, Firestore connection freshness, live box grid | Open Equipment, Incidents or Monitoring |
| **Equipment** | Every box with status / borrower / due time; search & filters | Add, edit, delete boxes and photos; set maintenance/missing/inactive status, per-item duration and device id; **Force return** (clears the loan, logs a `return`, notifies the borrower) |
| **Box monitoring** | Per-box sensor state, device heartbeat, last event | Inspect freshness and online/offline state; no writes |
| **Borrowers** | Account lifecycle, RFID status, current loans and history | Review pending accounts; approve/reject/suspend; assign, replace, disable, or mark RFID lost; edit profile; flag/unflag |
| **Extension requests** | Pending and reviewed borrower requests | Record reasoned approve/reject decisions for backend processing |
| **Borrowing policy** | Hours, closures, loan limits, grace and extension policy | Edit centrally stored policy with an audit reason |
| **History** | `transactions` log, newest first; filters by type / status / borrower / box / date; latest admin override audit | **Export CSV** of the filtered transaction rows |
| **Alerts / Overdue** | Overdue loans (escalated after the configured grace period) and escalation log | **Send reminder**, **Escalate & flag**, **Mark returned** |
| **Incidents** | Alert transactions plus camera-service events, merged with review records | Log a manual incident, filter by date/source/severity/borrower/box, review with evidence, assign, escalate, dismiss with reason, restrict/restore box, archive/restore, or archive all |
| **Notifications** | Borrower inbox across all accounts | Search and filter; read state stays borrower-owned |
| **Notification settings** | Admin alert preferences | Critical/high incidents, capture failures, overdue, device/camera offline, digest |
| **Security stats** | Hourly incident buckets for a selected date | Severity, invalid RFID, movement and system counts |
| **Surveillance** | Hourly `surveillanceSegments` metadata for a selected date | 24 hourly slots with status, size, duration and playback where available |

Overdue is derived exactly like the app: `status == "borrowed" && now > dueAt`.
Loan duration, due-soon window, and the escalation grace period are read from
`appConfig/borrowingPolicy`; nothing is duplicated in components.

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
  restriction, policy, extension, manual-return and incident-review changes.
- `devices/{deviceId}`: `name`, `status`, `lastSeenAt`, `firmwareVersion`,
  `ipAddress`, `boxCount`, `wifiRssi`, `freeHeap`, `sensorMask`, `timeValid`.
  Written only by the tower identity.
- `incidentReviews/{kind}_{sourceId}`: review status (`NEW`, `UNDER_REVIEW`,
  `ESCALATED`, `RESOLVED`, `DISMISSED`), note, reviewer, assigned admin,
  correlation id, resolution and timestamp.
- `notificationSettings/admin`: administrator alert preferences.
- `surveillanceSegments/{cameraId}-{date}-{hour}`: hourly recording metadata
  written by the camera service, with local URL or signed Storage playback URL. One per incident
  source; source events stay append-only.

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

The sketch publishes a basic `devices/{deviceId}` heartbeat (last seen, IP,
firmware, Wi-Fi RSSI, free heap, sensor mask, clock validity) and
`incidentReviews/{key}` is rendered by the dashboard. Extended component health,
sync-queue state, device restarts and reconciliation incidents are still missing,
so the UI shows "No heartbeat" or "No sensor update received" rather than
inventing a state.

Recent tower alerts without a linked camera event show a capture-pending state
for up to 90 seconds; after that they show the camera’s capture-failure reason.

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

The Firebase web configuration is supplied through environment variables. Copy
`.env.example` to `.env` and fill in the `VITE_FIREBASE_*` values from Firebase
Console → Project settings. `.env` is git-ignored.

## 2. Publish the security rules (required once)

The Android app's original rules only let borrowers see their own data, so the
dashboard needs the extended rules in **`firestore.rules`** (this folder):

1. Firebase Console → **Firestore Database → Rules**.
2. Replace the entire rules text with the contents of `firestore.rules`.
3. **Publish**.

Borrower access stays scoped to borrower-owned records; admin branches allow
the dashboard to manage shared records. Equipment and transaction writes are
restricted to administrators and the tower device — borrowers cannot create
boxes or finalize loans. Publish the updated rules to enable the `rfidCards`,
`appConfig`, `extensionRequests`, `adminActions`, `devices`, and
`incidentReviews` contracts. Only admins can edit policy/card data and review
requests; admin audit records are immutable.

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
- **Box monitoring** shows "No heartbeat" until the firmware publishes
  `devices/{deviceId}` and "No sensor update received" until it writes
  `equipment.lastUpdatedAt`. This is intentional: stale data is never shown as live.
- **Incidents** merges tower alerts with camera events; saving a review or
  archive creates an `incidentReviews` document and an `adminActions` audit entry.
  The review dialog shows the incident details and camera photo together.
  Flushing archives all active incidents without deleting the original events or
  evidence; use the Archived filter to restore them.
- **Overdue** is the old Alerts page with only loan-deadline actions; security
  events live exclusively in Incidents. `/alerts` redirects to `/overdue`.

### Violation photos

On the computer running SmartDock Snek, follow `SmartDock_Snek/SETUP.txt` to
configure the Firebase Admin service account for `eldroid-nullpoint`. Publish
this project's `firestore.rules`, then open **Alerts → Violation photos** using
an administrator account. Unauthorized box changes and denied RFID scans show
up as Snek syncs its local recordings. Select **View photo** to open the snapshot.
The dashboard loads the JPEG from Firestore on demand. A Storage bucket is
optional for the monitor's original photos and video clips.

## 5. Deploy (optional)

`npm run build` and host `dist/` anywhere static (Firebase Hosting, Netlify,
Vercel, GitHub Pages). The router uses clean URLs, so configure the host to
rewrite all paths to `index.html`. Add the hosting domain under Firebase Console
→ Authentication → Settings → **Authorized domains**.

## Project layout

```
firestore.rules            security rules (borrower + admin)
index.html                 Vite entry
src/firebase.js            Firebase app / auth / firestore (env-driven)
src/config/                site branding, policy schema defaults, display thresholds
src/hooks/policyContext.js live loan helpers bound to appConfig/borrowingPolicy
src/utils/loan.js          port of the app's LoanPolicy + TimeFormat (document shapes, due logic)
src/hooks/useData.js       live listeners for equipment / users / transactions / notifications / requests / audit
src/services/*.js          Firestore writes, admin workflows and audits
src/context/               AuthProvider (admins/{uid} check) and toasts
src/components/            layout (sidebar/topbar), UI primitives, feature components
src/pages/                 Login, Dashboard, Equipment, Box monitoring, Borrowers, History, Overdue, Incidents, Notifications, Extensions, Policy
public/equipment/         placeholder equipment photo
```

## Notes

- Admin fields added to `users/{uid}`: `flagged` (bool), `flagReason` (string),
  `flaggedAt` (ms). The Android app ignores unknown fields.
- Escalation writes `transactions/overdue_{boxId}_{borrowedAt}` (type `overdue`);
  manual alerts write `type: "alert"` rows with an optional `note`.
- The dashboard is light-theme only, using the app's palette
  (`#16362B` dark green, `#3E8E5A` green, `#DCEFE2` light green, amber/red
  status tones) and the same flat, bordered, rounded card style.
- `Eldroid_NullPoint/` inside this folder is an ignored copy of the Android
  borrower project kept for reference; it is not part of the web build.
