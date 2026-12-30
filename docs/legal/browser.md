---
title: Cookies, browser storage and location policy
description: Current operative policy of Divine Hindu Cosmos.
---

# Cookies, browser storage and location policy

**Effective 1 December 2026.** Read with the [Privacy Policy](privacy.md), [Terms and Conditions](../disclaimer.md) and [Legal Centre](index.md).

## 1. Browser technologies

Cookies are small browser records; localStorage, sessionStorage, IndexedDB, browser caches and authentication persistence are separate technologies. Divine Hindu Cosmos uses browser-local storage for selected settings and devotional features, session storage for feedback cooldown, and Firebase browser-local authentication persistence when configured. A hosting or identity provider may also use cookies or related records. Browser and provider storage behaviour can vary by browser, device and service. Necessary browser records support user-requested functionality. Non-essential analytics or advertising must not be introduced without appropriate disclosure and consent where required.

## 2. Local data inventory and controls

- Theme, language, accessibility and navigation settings may be remembered on the device. Reset through the relevant setting or browser site-data controls.
- Guest favourites and saved shortcuts may persist locally; signed-in favourites may be synchronized to Firestore. Removing a cloud favourite while signed in differs from clearing browser records.
- Japa counts and practice history are device-local in Divine Hindu Cosmos. Reset or erase through the relevant feature; do not assume that signing out clears these records.
- The devotional journey stores routines, selected references, self-reported sessions (up to 50), a routine library (up to 10), shortcuts and optional journal notes. Use the individual erase controls; uncheck journal storage and save, or erase the saved journal. These records are not encrypted by Divine Hindu Cosmos and may remain visible to another person using the same profile.
- Reader progress and related settings may be local. Browser clearing can remove progress. Feature-level deletion is preferable to indiscriminate storage clearing.
- Feedback cooldown uses session storage for a 60-second client-side interval, where available. Contact fields are not intentionally saved in browser storage by that form. Browser autocomplete or provider retention is separate.
- Firebase authentication persistence may keep you signed in after closing the browser. Sign out on shared devices. Sign-out is not account deletion.

## 3. Location and sharing

Panchang/ephemeris may use stored named locations, timezones, temporary manual coordinates or device location after permission. Current/manual coordinates are session-only; shared-link overrides are not saved as the preferred city. Revoke geolocation through browser site settings; choose a named location manually when possible. The device or operating system may apply its own location processing. Bundled place search operates offline. Online India place search is disabled by default. If explicitly enabled by the Operator, the fallback sends a typed search string, rather than GPS coordinates, to https://nominatim.openstreetmap.org/search when no bundled match is available. Do not type a private residential address unless necessary. See [OpenStreetMap attribution](https://www.openstreetmap.org/copyright) and [GeoNames](https://www.geonames.org/).

Native share or clipboard controls can copy the current page URL, potentially including parameters. Inspect or remove personal coordinates, identifiers or dates before sharing. A recipient, browser history, clipboard or service may retain that information. Divine Hindu Cosmos cannot recall links already shared.

## 4. Managing and erasing records

Use per-feature controls before deleting all site data. Browser site data is generally origin-scoped (ashishbharani.github.io), not solely path-scoped; clearing the origin may affect other pages under the same host. Clearing browser history alone may not clear local storage, cookies, caches or authentication. Browser settings can block site storage but may impair functionality. Export/copy important non-sensitive records before deleting if the feature supports it. Erase data from other devices separately. Cloud records require separate deletion or a verified privacy request. Never rely on a storage reset to erase a provider's logs, legal records or previously sent feedback. No recovery of deleted private local records is guaranteed.

## 5. Practical privacy controls

The [Privacy and User Rights Centre](rights.md) distinguishes local records from synchronized records. Browser permission is not general privacy consent. Do not paste credentials or personal identifiers into shared URLs. On family or shared devices, sign out and use available feature-specific erase controls; clear the entire origin only if you intend to remove other data stored there. Browser extensions, device backups and external services operate independently of Divine Hindu Cosmos. The site cannot recall copies exported, sent or stored elsewhere.
