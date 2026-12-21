# Organic Growth Engine review stack

1. v1.0 applies catalogue discovery descriptions and audits real sitemap output.
2. v1.1 adds reciprocal, explicitly authored language-edition infrastructure, a static editorial feed, a wide card for Site Updates, and a source-backed festival discovery export. The language registry is empty until equivalent public translations are reviewed. Do not interpret interface-only translations as distinct pages.
3. v1.2 adds local-only Telegram and IndexNow preview plans and diagnostics. No scheduler, network client, key, token, endpoint submission, channel posting or paid service is configured. GitHub Pages project URL ownership and IndexNow key placement must be verified separately before any activation. Do not attach the diagnostics output to the published site.
4. v1.3 gives eligible public Living Light pages a native Share control where supported, Copy link, a copyable caption and two optional downloads. The generic branded 1080×1080 and 1080×1920 JPEGs use the existing sapphire PWA emblem and never contain visitor data. It does not change the literal Home or the separate Reader sharing tools. No platform SDK, account, tracking or posting is installed.

Run the regular strict MkDocs build and tests. To inspect a local review plan:

```sh
uv run python scripts/growth_diagnostics.py --changed-url https://ashishbharani.github.io/devotional/site-updates/
```

Review each branch against its predecessor. No rollout is needed to undo this unmerged stack: close the PRs newest first and leave main unchanged. If separately approved and merged later, use new revert PRs in reverse dependency order (v1.3 → v1.2 → v1.1 → v1.0), retest the resulting tree, and deploy through normal Pages gates. Do not reset or force-push shared branches. External activation is a separate decision.
