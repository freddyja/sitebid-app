# Changelog — v001

SiteBid v29 (rebuild v001). First clean build of the field quote tool.

- Split the single HTML file into modules: catalog, wizards, questions, pricing, storage, documents runtime, and company config.
- Replaced embedded logos with a SiteBid wordmark. No image files were downloaded.
- Jobs save on the device under the previous keys (`quote-index`, job ids, `price-book`, `invoice-counter`, `oliva-keep-margin`). Wrapped `{value}` records and Won/Lost statuses still load.
- Installable offline shell (manifest + service worker).
- Fixed wizard quantities counting twice when you step back, damaged-job JSON, and `maximum-scale=1`.
- Version label at this step: v29 (rebuild v001). Later passes move the visible label to v005.
