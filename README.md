# SmartDock Administrator Dashboard

React + Vite web dashboard for **SmartDock**, the IoT-enabled RFID-based equipment
management system by team NullPoint (Eldroid). This is the *administrator / staff*
side described in the Functional Requirements Specification (FR-04, FR-07, FR-10);
the borrower side is the Android app in `Eldroid_NullPoint/`, which shares equipment
records and administrator-uploaded photos with this dashboard.

Both clients share one Firebase project (`eldroid-nullpoint`) and the same four
Firestore collections: `users`, `equipment`, `transactions`, `notifications`.
Everything the dashboard shows is a live `onSnapshot` listener, and every write
uses exactly the document shapes the Android app and the security rules expect
(epoch-millisecond integers, never Firestore Timestamps).

## What the admin can do

| Page | Data | Actions |
|---|---|---|
| **Dashboard** | Stat tiles, live box grid, overdue loans, recent activity | Seed the 10 sample boxes when the tower is empty |
| **Equipment** | Every box with status / borrower / due time; search & filters | Add, edit, delete boxes and photos; **Force return** (clears the loan, logs a `return`, notifies the borrower) |
| **Borrowers** | Every registered account, RFID card, items held, standing | Edit name, **register RFID card UID**, toggle reminders, **flag / unflag** account (FR-07); view loans, history and inbox |
| **History** | Complete `transactions` log, newest first; filters by type / borrower / box / date; search | **Export CSV** of the filtered rows |
| **Alerts** | Overdue loans (escalated after a 1 h grace period), unauthorized-removal alerts (FR-04), escalation log | **Send reminder**, **Escalate & flag**, **Mark returned**, **Log an alert** |

Overdue is derived exactly like the app: `status == "borrowed" && now > dueAt`.
Loans last 24 h; "Due soon" is the last hour.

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

The borrower rules are kept verbatim; the admin branches are added with
`|| isAdmin()`, so the Android app keeps working unchanged.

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
  borrower's inbox gets a "Returned …" entry, History shows the `return` row.
- Edit a borrower's RFID UID (`04 a3 2b 1c` is saved as `04 A3 2B 1C`; `12` is
  rejected) → the phone's Profile screen shows the new value.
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
src/hooks/useData.js       live listeners for equipment / users / transactions / notifications
src/services/*.js          every Firestore write (equipment, users, alerts)
src/context/               AuthProvider (admins/{uid} check) and toasts
src/components/            layout (sidebar/topbar), UI primitives, feature components
src/pages/                 Login, Forgot password, Dashboard, Equipment, Borrowers, History, Alerts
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
