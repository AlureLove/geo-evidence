# Evaluating GEO claims

Use this reference to separate what available evidence actually supports from what still requires verification.

## Reusable claim checks

| Common claim | How to handle it |
|---|---|
| Setting GPTBot in curl counts as a live ChatGPT Search test | Log it only as a simulated user-agent response test. GPTBot and OAI-SearchBot serve different roles. Measure live product answers separately. |
| AI only reads the first byte and never executes JavaScript | Inspect both initial HTML and rendered output, then assess based on each target platform's documented capabilities. |
| A 404 on robots.txt blocks crawling | Check each platform's status-code semantics. Google generally treats a 404 as no crawl restrictions. |
| Allowing more training crawlers increases recommendations | No such guarantee exists. Keep training and retrieval controls separate and preserve client preferences. |
| AI can never read content inside images | That claim overreaches. Providing verified text still improves accessibility and maintainability. |
| llms.txt is a universal standard prioritized by all AI systems | It is a proposal adopted by some tools. Verify platform adoption and ranking impact separately. |
| More Schema is always better and FAQ markup guarantees higher visibility | Add only accurate, applicable markup. Evaluate platform support, user value, and ranking impact separately. |
| Without Chinese URLs, Chinese AI search cannot cite a site | Dedicated localized URLs help users access content, though cross-language citations still occur. |
| Higher character counts or more pages prove GEO worked | Those metrics only indicate readability or coverage changes. Gather independent recommendation and business evidence. |
| Adding authoritative sources boosts visibility by 115% for any site | That figure came from a specific experimental cohort and cannot be generalized into a client promise. |

Check each platform's own documentation first. Evaluate research studies by date, sample, metrics, and controls. Platform behavior changes over time, so avoid treating blog posts or vendor claims as permanent rules.

## Primary sources and verification links

- [Google AI search optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) — Core search fundamentals still apply. Avoid treating `llms.txt` as a Google ranking tool.
- [llms.txt proposal](https://llmstxt.org/) — Useful for understanding doc navigation and plain-text conventions without assuming platforms fetch it.
- [OpenAI crawlers](https://developers.openai.com/api/docs/bots) — Verify separate roles for search, training, and user-triggered fetches.
- [Google JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) and [robots.txt specification](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) — Confirm actual crawling and rendering behavior.
- [Google Search documentation updates](https://developers.google.com/search/updates) — The 2026-06-15 entry notes the removal of FAQ rich result documentation because that display feature was retired. Evaluate FAQPage vocabulary, content usefulness, and Google display support separately, and recheck before future use.
- [Original GEO paper](https://arxiv.org/html/2311.09735v3) — The 115.1% figure in the table applies to sources previously ranked fifth rather than a sitewide average gain.
- [Ahrefs ChatGPT citation study](https://ahrefs.com/blog/why-chatgpt-cites-pages/) — Distinguish retrieved candidates, opened pages, and final citations. Statistics vary by sampling channel.
- [SE Ranking llms.txt study](https://seranking.com/blog/llms-txt/) and [Mintlify docs access log study](https://www.mintlify.com/blog/how-often-do-llms-visit-llms-txt) — Deployment and crawler hits are distinct metrics from citation gains.
- [Tw93 GEO article](https://tw93.fun/2026-05-01/ai-visibility.html) — Helpful for organizing high-value facts and entry points, while specific impact claims need independent verification.
