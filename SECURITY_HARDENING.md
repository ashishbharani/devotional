# Phase 1 security hardening: source and CI

This package changes repository source only. It does not deploy Firestore rules, change an account or a GitHub ruleset, inspect production records, or enable new integrations. Repository publication is separate from Firebase rules deployment. Verify currently deployed rules independently using an authorized owner-controlled test process before claiming parity.

## Favourites field validation

New writes must retain required string keys `id`, `title`, and `location`, the exact work ID, and the existing allowed set of optional keys. Optional text must be a string if supplied and is bounded (category 1024, group 2048, language/form 512, tier 64, youtube 8192). The ID allows 512 characters and must be nonempty; title and location allow 4096. Optional time fields are integers in 0..253402300799999 milliseconds. Empty strings and absent optional values stay valid. The current client writes string-coerced metadata and integer timestamps. The rules do not impose a new URL scheme on historical records; existing client-side link validation remains applicable. Old malformed records are still readable and deletable by their owner. An update to a malformed legacy record must result in a valid complete document; verify compatibility against authorized synthetic test data before deployment.

The standalone `scripts/test_firestore_rules_emulator.mjs` uses only an explicitly identified loopback emulator and a fixed synthetic demo project. Never point it at hosted Firestore. For a separate temporary npm workspace, install pinned `@firebase/rules-unit-testing@6.0.0`, `firebase@13.5.1`, and `firebase-tools@16.0.1` with Node 24.12+ and Java 25+. Copy the rules and fixture to that workspace, use the official local Firestore emulator on 127.0.0.1 and the demo project named in the fixture. No cloud login is needed. See [Firebase local Rules testing](https://firebase.google.com/docs/rules/unit-tests) and [Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite). The test-only tooling is not a website dependency. The candidate was exercised against official Firestore emulator v1.23.0 using Node 24.24.0, Temurin Java 25.0.5.1, and pinned packages above; the controlled test returned exit 0. The first attempted Java 21 invocation failed before emulator startup and was replaced with the required Java 25 runtime. Production rule parity remains unverified.

## Workflow action provenance

On 26 December 2026 UTC, the exact commits behind the existing upstream major-version references and their action definitions were inspected. No major-version update is implied. Top-level pins cover every current `uses:` step in eight workflows (82 references) and all fifteen checkouts explicitly disable persisted credentials. Review new pin changes upstream, update the contract test, and run hosted checks before release.

| Previous reference | Exact upstream commit |
| --- | --- |
| `actions/checkout@v4` | [11d5960a326750d5838078e36cf38b85af677262](https://github.com/actions/checkout/commit/11d5960a326750d5838078e36cf38b85af677262) |
| `actions/setup-node@v4` | [49933ea5288caeca8642d1e84afbd3f7d6820020](https://github.com/actions/setup-node/commit/49933ea5288caeca8642d1e84afbd3f7d6820020) |
| `pnpm/action-setup@v4` | [b906affcce14559ad1aafd4ab0e942779e9f58b1](https://github.com/pnpm/action-setup/commit/b906affcce14559ad1aafd4ab0e942779e9f58b1) |
| `astral-sh/setup-uv@v6` | [d0cc045d04ccac9d8b7881df0226f9e82c39688e](https://github.com/astral-sh/setup-uv/commit/d0cc045d04ccac9d8b7881df0226f9e82c39688e) |
| `actions/configure-pages@v5` | [983d7736d9b0ae728b81ab479565c72886d7745b](https://github.com/actions/configure-pages/commit/983d7736d9b0ae728b81ab479565c72886d7745b) |
| `actions/upload-pages-artifact@v3` | [56afc609e74202658d3ffba0e8f6dda462b719fa](https://github.com/actions/upload-pages-artifact/commit/56afc609e74202658d3ffba0e8f6dda462b719fa) |
| `actions/upload-artifact@v4` | [ea165f8d65b6e75b540449e92b4886f43607fa02](https://github.com/actions/upload-artifact/commit/ea165f8d65b6e75b540449e92b4886f43607fa02) |
| `actions/download-artifact@v4` | [d3f86a106a0bac45b974a628896c90dbdf5c8093](https://github.com/actions/download-artifact/commit/d3f86a106a0bac45b974a628896c90dbdf5c8093) |
| `actions/deploy-pages@v4` | [d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e](https://github.com/actions/deploy-pages/commit/d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e) |

Only the deploy job receives Pages/OIDC write permissions; base-grade reads Pages configuration, build uses contents-read, and public verification reads only contents/actions. The configure-pages pinned definition defaults enablement to false; this assumes an already-configured Pages site. The published Pages composite internally invokes `actions/upload-artifact@v4`; pinning its top-level commit does not eliminate the nested mutable reference. Do not treat these changes as a security certification or an exhaustive audit of action internals/remote downloads.

The exact-release sequencing contract remains fail-closed; its only pin-related changes are to match the reviewed commit identifiers rather than moving tags. The new `scripts/test_workflow_security.py` runs in the PR base-grade lane and tests unsafe mutable tags, persisted checkout credentials and broad build write access. Actual hosted PR tests and authorized production deployment are still required, especially for Pages configuration access and artifact handoff.
