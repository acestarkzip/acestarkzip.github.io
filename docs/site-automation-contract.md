# Website / Notion automation contract

The website repository owns navigation, design, shared assets, authentication, community, administration and Cloudflare configuration. The Notion exporter owns TIL, translations, generated articles, article media, SEO slugs, sitemap and RSS.

The four shared home/archive HTML files contain explicit paired content markers. Only their content blocks, post counts, post-list busy state and archive collection JSON-LD may be modified by the exporter. Do not remove or rename markers without coordinated exporter changes.

When changing shared UI, keep both language homepages, both archive indexes and the Korean article template aligned. The exporter reads navigation and shared JS versions from the homepages for generated article pages. The website contract CI checks markers, navigation links and shared JS versions; exporter CI independently checks its write boundary. Git rebase conflicts must fail rather than force-push.

Changes to shared UI should land in this repository first; exporter contract changes should be reviewed against the latest main branch. Never publish real credentials, account data or private screenshots in generated content.

See https://github.com/acestarkzip/notion-to-github for the exporter.
