# Changelog — v004

Removed the PIN lock, per Freddy. No replacement password.

The snapshot’s PIN was not a local encryption key. `storageGet` / `storageSet` called `GET/POST/DELETE /api/kv/<key>` with header `X-Tool-Pin`. A 401 prompted “Enter the Oliva tool PIN to open saved jobs” and stored the accepted PIN in `oliva-tool-pin`. A 503 alerted “Saving is turned off on this site.” That gate protected the shared Netlify Blobs job store (the quote index, each job blob, the price book, and the invoice counter).

This app never calls that server. Jobs are written straight to `localStorage`. The app opens on Your Jobs or a new quote. `oliva-tool-pin` is not read or written. `oliva-keep-margin` is unchanged.

Verified: a cold load opens on the new-quote screen (title SiteBid, no dialog). Saving “No Lock Job” and reloading shows that job. The client proposal PDF opens with the customer name and grand total. No dialog appeared.
