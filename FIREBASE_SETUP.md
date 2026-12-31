# Firebase setup for Google sign-in and synced favourites

The website works without Firebase: everyone can browse, and guest favourites stay in the browser. Complete these steps only to enable optional Google sign-in and cross-device favourite synchronization.

The existing Web configuration is already populated. HDC rebranding does not
require a new Firebase project or changes to its `udhc-devotional` identity,
authorized domains, user records or favourites paths. Preserve those identifiers.

## 1. Create or select a Firebase project

1. Open [Firebase Console](https://console.firebase.google.com/).
2. Choose **Create a project**, or select a project you already control.
3. Analytics is not required for this website; you can leave Google Analytics disabled.

## 2. Add the website as a Web App

1. On **Project overview**, select the Web icon (`</>`).
2. Enter a nickname such as `HDC — Hindu Devotional Collection Website`.
3. Do not enable Firebase Hosting; GitHub Pages remains the host.
4. Select **Register app**.
5. Copy the `firebaseConfig` values shown by Firebase.

## 3. Paste the public Web configuration

The original `docs/javascripts/abp-firebase-config.js` is a legacy compatibility URL for the old account service. Do not replace its values for a different project. Use a separate content-addressed configuration and coordinated account entry for a separately reviewed new project, as described below.

Firebase Web configuration identifies the project; it is not a service-account secret. Never add a service-account JSON file, private key, Admin SDK credential, or password to this repository.

## 4. Enable Google Authentication

1. In Firebase Console, open **Build → Authentication**.
2. Select **Get started** if prompted.
3. Open **Sign-in method → Add new provider → Google**.
4. Enable Google, choose the required support email, and save.
5. Under **Authentication → Settings → Authorized domains**, add `ashishbharani.github.io`.
6. For local testing, ensure `localhost` is also authorized. Add it manually if it is not listed.

## 5. Create Cloud Firestore and install the rules

1. Open **Build → Firestore Database → Create database**.
2. Choose the production/locked mode and the region you prefer.
3. Open the **Rules** tab.
4. Copy the complete contents of `firestore.rules` from this repository into the editor.
5. Select **Publish**.

The supplied rules allow a signed-in user to access only `users/{their uid}/favourites/*`. They deny all other reads and writes. Do not use open test-mode rules in production.

## 6. Test locally

1. Run `uv sync`.
2. Run `uv run mkdocs serve`.
3. Open the exact localhost address printed in the terminal (normally `http://127.0.0.1:8000/devotional/`).
4. Select **Sign in**, allow the popup, and choose your Google account.
5. Add a heart beside a work, open **My Favourites**, then sign out and back in.

If Firebase reports `auth/unauthorized-domain`, add the hostname shown in the error to **Authentication → Settings → Authorized domains**. If the popup is blocked, allow popups for the site and select **Sign in** again. If Firestore reports `permission-denied`, republish `firestore.rules` and confirm the user is signed in.

## 7. Test on GitHub Pages

After the feature branch is reviewed and merged, wait for the GitHub Pages workflow to finish, then open <https://ashishbharani.github.io/devotional/> in a private window. Test sign-in, add/remove favourites, refresh, and confirm the same favourites on another signed-in device.

The Japa Counter is deliberately separate. Its practice name and counts stay only in that browser and are never sent to Firebase.

## Project isolation and rollback (future cutover must be reviewed separately)

The original `udhc-devotional` project and its legacy local account/guest storage are retained for compatibility. Other verified Firebase projects use distinct typed IndexedDB account keys and project-specific session hints; they do not read or upload legacy account records, even if a UID matches. New-project guest favourites are not automatically transferred. A signed-in user may expressly choose to copy guest favourites; guest copies stay on this device. This is not a migration of old cloud records.

Keep development/staging Firebase configuration separate from the live configuration. A private isolated localhost build can use the new project's public SDK fields before the strict build so the PWA shell and version are correct. Do not initialize Analytics, add a production domain, change rules or credentials, or switch production until actual staging account and same-origin upgrade/rollback tests and a separate owner-approved migration decision are complete. An old binary rollback to the original project retains its original local account keys; new-project records remain isolated and are not silently discarded. Access to the old backend or an explicit decision about unavailable old cloud records is still necessary before any live switch.

For mixed-generation safety, do not replace the existing live Firebase config URL with another project's config. The current service worker may temporarily serve older JS from its cache. Ship the project-scoped safeguards with the old configuration first. A later separately approved cutover must use content-addressed project configuration and coordinating Firebase/favourites entry URLs, with the original URLs continuing to deliver the original old-project config/binary pair. Test old/new cached pages and rollback before any cutover; mere cache-version changes are not proof that mixed old/new code is safe.

## Fresh Firebase preparation (no live cutover)

The optional fresh account generation prepares the separate `divine-hindu-cosmos` project as a fresh backend. This is not a migration of old cloud records. The existing backend, legacy account storage and operation outbox remain untouched. Old cloud records have not been independently inventoried; this does not establish that their contents can be recovered or migrated. New-account identities remain project-specific, and guest copies require an explicit user action. The earlier account service is not selected by fresh pages, but its original URLs still serve the original code/configuration pair for cached legacy pages or a reviewed rollback.

The optional generated account pair uses content-addressed configuration and core URLs with independent SRI, a unique frozen binding, exact project and origin guards, and a guest-only fallback if the new config is unavailable or invalid. Both old and new URLs remain in the shell. No global old-project configuration is rewritten. Do not enable the `HDC_FRESH_FIREBASE_ACCOUNT=1` gate in normal production builds merely because the account code has been prepared. The gate defaults off. The isolated `http://localhost:18763/devotional/` qualification must block all Firebase/Google requests and use synthetic local identities. Verify exact byte inventory, the same-origin old/new cached documents, mixed Material instant navigation, worker upgrade and rollback, raw and typed outboxes, missing/tampered/wrong-origin config fallback, explicit guest-copy behavior and ordinary route accessibility. Existing account and historical tests remain mandatory.

Prior private staging account/rule tests passed against the exact new project, but that does not authorize changing the active backend, authorized domain, project settings or creating any additional real test account. Obtain separate approval for the production authorized domain, the exact normal release and the live cutover. Do not use paid Firebase services, enable Analytics, transfer old cloud data, or reset local guest/account storage. Preserve the old four script URLs and versioned immutable account files for any staged rollback. A future host/origin change requires separate origin and authorized-domain review.
