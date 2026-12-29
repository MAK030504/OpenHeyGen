# mecard

[mgrau/mecard](https://github.com/mgrau/mecard/tree/12b88000d905549f92c237c36ed7b6c27018f9ea) at 12b88000d905549f92c237c36ed7b6c27018f9ea, MIT.

Copied card.css, card.js, vcard.js and LICENSE unchanged. The browser adapter in ../../portable.ts supplies the profile from Studio, uses TextEncoder for UTF-8 lengths and embeds the player, contact download, native sharing and licence in one offline file. Omitted the Node build, hosting workflow, QR generator, PWA, sample content, artwork, development files and tests.

The same adapter embeds the already pinned [MiniSearch 7.3.0](https://github.com/lucaong/minisearch/tree/ae3a1ef89accacf06f40c6fb0f102145898a2092) npm entry and its MIT notice for offline questions. Studio owns generation, project recovery and the permission checks before handing a visitor's message to their email app. Neither upstream project provides these integrations.
