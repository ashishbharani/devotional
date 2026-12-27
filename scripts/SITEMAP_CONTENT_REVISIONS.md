# Sitemap freshness policy

`lastmod` describes a significant update to the indexed page, not a build,
site-wide template refresh, file modification time, Git commit timestamp,
historical edition date, event/observance date, a notice's effective date,
or a news-item date. It is optional. For unknown or incomplete revision
evidence, omit it; keep the canonical URL.

References: [Sitemap protocol](https://www.sitemaps.org/protocol.html) and
[Google Search Central](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

No existing authored or generated page has verified page-specific revision
evidence that meets the contract. No dates are introduced by this repair.

If a future editorial review records the significant on-site content change,
an eligible authored Markdown page may declare all four fields together:

```yaml
hdc_content_revision:
  date: "YYYY-MM-DD"
  canonical_url: "<exact canonical URL>"
  body_sha256: "<64 lowercase hexadecimal SHA-256 of the exact UTF-8 page.content>"
  review_reference: "<durable editorial evidence reference to the dated significant change>"
```

The above is a schematic, not a valid revision record. A reviewer must check
the evidence reference, date and affected content; the build validates the date,
canonical URL, referential completeness and rendered Markdown body digest, but
cannot independently attest the human review or external evidence. Do not
auto-populate these fields from timestamps. A changed body, invalid or future
date, missing reference or changed canonical URL causes the date to be withheld
until reviewed again. Body fingerprinting is a conservative invalidation check,
not a full-page content-change detector. Shared templates, structured metadata,
post-render injection, and the Living Light homepage replacement require their
own separately reviewed final-content assurance; the homepage is always held
under this pre-install contract.

The custom XML template preserves the existing stock MkDocs URL order and
escaping, canonical preference, link exclusion, and preexisting noindex
filter. MkDocs continues to generate the matching gzip stream. No indexing
notification, external service, robots restriction or URL changes are added.
