# Domain playbooks

Pick the row that matches the current business. Avoid forcing every project to set up map listings, trilingual sites, or booking pages.

| Business type | Priority real-world questions | Key sources and external touchpoints | Conversion goals |
|---|---|---|---|
| Local dining, retail, and services | Location, hours, pricing, booking, party size and service terms | Official service pages or menus, map listings, local directories actually used in that market | Calls, directions, confirmed bookings, store visits |
| SaaS and apps | Capabilities, supported platforms, pricing, integrations, migration, limitations | Product and pricing pages, documentation, changelogs, real app stores and integration directories | Trials, activations, paid upgrades, qualified inquiries |
| Open source and developer tools | Installation, version compatibility, examples, license, common errors | Official repository, README, versioned docs, package registry pages | Installs, downloads, active usage |
| E-commerce | Specs, compatibility, stock, pricing, shipping, returns | Product pages, live product data feeds, relevant marketplace feeds | Add-to-cart, checkout, fulfillment, net orders after returns |
| Content, research, and professional services | Original findings, author credentials, evidence, methodology, scope limits | Author pages, primary research or case studies, credentials, credible citations | Reads, subscriptions, downloads, qualified leads |

## Content modeling

Use an existing CMS, a controlled spreadsheet, or versioned JSON/YAML as the shared source of truth. Track the source, update timestamp, effective scope, and confirming owner for each field. Build on existing editorial workflows instead of standing up a complex knowledge platform just for GEO.

Drive web pages and machine-readable representations from the same data. Sync or manually verify external platforms within your permissions and log their status. Internal sign-off does not mean a third party has reviewed and published the update.

Organize pages around user questions rather than mechanically creating one page per question. Consolidate overlapping content. Split out dedicated pages for specs, pricing, case studies, directions, or tutorials only when each supports an independent decision. Gather third-party evidence from real usage, industry events, editorial coverage, and customer reviews, and never buy fake endorsements.

## Local business considerations

Confirm the business name, address, phone number, store ID, and service area. Distinguish branches, co-located venues, relocations, and businesses with similar names. Claim existing listings first to avoid creating duplicate profiles.

Start platform verification early in parallel with website updates. Keep holiday hours, location changes, menus, and booking links up to date. Invite genuine customers to leave reviews without offering incentives for positive ratings or filtering only for satisfied buyers.

Match test languages and regions to the target audience. For a local business in Japan, testing only in English cannot justify claims about local visibility. Likewise, serving users in China does not automatically dictate a specific AI platform. Confirm the target demographic and the channels they actually use first.

## Developer product considerations

Accurate documentation versions, API behavior, and install commands take priority over brand messaging. Provide minimal runnable examples along with clear deprecation and compatibility notes. Markdown docs and doc indexes may serve coding agents directly. Evaluate that utility separately from consumer search rankings.

## Frequently changing content

Assign update ownership and freshness expectations for inventory, pricing, operating hours, and software versions. Caches and batch exports introduce lag, so set refresh policies based on business tolerance rather than imposing a universal one-hour refresh rule. Clearly state taxes, currency, and applicable regions for every price.

## Scope and cost

Itemize page, entry, and language counts, legacy compatibility work, content verification ownership, external platform scope, tested products and run counts, revision rounds, and ongoing maintenance duties. Break down one-time build work, hosting, content updates, and monitoring as separate line items.

Deliver an audit when the client asks only for an audit. When a sound technical foundation already exists, direct budget toward real gaps instead of billing to rebuild it. Before comparing vendor quotes, align deliverable scope, account and code ownership, and exit migration terms.
