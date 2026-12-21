# SOLCOVE

SOLC trading, treasury tools and receipt inspection for Solana and Solana Classic.

[Board index](https://cianmanrun.github.io/solc/) · [Terminal](https://cianmanrun.github.io/solc/app.html) · [Local wallet guide](https://cianmanrun.github.io/solc/download.html#companion)

## Distribution

The browser site ships in the root folder. GitHub Pages publishes it with the existing workflow. The local companion serves the same files from site/ and adds loopback-only services. A public wallet address is sufficient for balance reads. A supported Solana wallet is required to submit a transfer or trade. No seed phrase belongs in this project.

Use Node.js 24 LTS. Run the checked-in version with `npm start` and open [the local site](http://127.0.0.1:4391/). The server binds to 127.0.0.1. Keep it local. Do not proxy the companion to a public host.

## Capabilities and trust boundaries

- Terminal searches Jupiter for tokens, quotes exact-input swaps and charts GeckoTerminal history. The public RPC defaults to PublicNode. An indexed lookup can fall back to canonical associated accounts for SOLC, USDC, the selected token and watchlist. That fallback cannot discover arbitrary other token accounts. Reconciled dollar values use price observations at request time.
- Vault checks network genesis hashes independently and displays finalized balances. Solana transfers are constructed locally with Solana Kit. The preview shows fees, potential account creation and an unsigned simulation before the wallet request. Classic reads depend on the external gateway. The official bridge handles all bridge deposits and releases. Its single operator is a separate trust assumption.
- The receiving address book uses PBKDF2-SHA-256 with 600,000 iterations and AES-256-GCM. Keep the passphrase and encrypted backup independently. Site storage is shared with pages on the same origin. Use an isolated browser profile and a dedicated trusted origin. Public addresses are not validated for ownership. Confirm the full destination independently.
- Exchange fetches ChangeNOW floating estimates for SOL to XMR or ZEC. Destination support, recipient verification, fees, refunds, and settlement depend on the provider. A ZEC quote does not promise shielded delivery. The public site links to the provider. The local companion can request and check orders with an operator-supplied API key. No funds are automatically sent to orders.
- Agent runs one-shot spot-price rules on a visible tab. Reserve proposals verify a finalized Jupiter sale signed by the connected fee payer, then use the owner's cost basis. Review net wallet changes including rent and any other instructions. A reserve rule cannot authorize spending. No unattended trader or background custody service is included.
- Activity stores up to 500 entries per browser profile. A signature is recorded before a broadcast attempt. Automatic status checks cover up to four recent pending items per cycle for ten minutes while visible. Review older or ambiguous results manually by signature. Local history, trade records, settings, watchlists and alert rules are plaintext site data. Export only to a trusted location.
- Network offers opt-in IP, DNS and WebRTC checks. Wallet extensions have their own paths. The companion can read the official relay status, installed WireGuard interfaces and the last handshake, and run a Tor exit check. These diagnostics do not configure networking or anonymize the terminal.

## Local integration

Start the relevant wallet service yourself and supply its loopback credentials only in the server process environment. Use a dedicated OS account and the least privileged RPC access available. curl must be installed for the wallet readers. No wallet secrets or provider keys are included.

| Optional variable | Purpose |
| --- | --- |
| SOLCOVE_PORT | Local HTTP port, default 4391 |
| XMR_RPC_LOGIN, XMR_RPC_PORT | Restricted monero-wallet-rpc username and password separated by a colon. Digest authentication, default port 18083 |
| ZEC_RPC_LOGIN, ZEC_RPC_PORT | zcashd RPC username and password separated by a colon. Loopback HTTP Basic, default port 8232 |
| CHANGENOW_API_KEY | Your ChangeNOW API v2 account, required only for local order creation and lookup |
| SOLCOVE_TOR_PORT | Existing Tor SOCKS listener on 9050 or 9150 |

The local reader supports open Monero accounts and zcashd unified accounts. These connections are read-only. Private spending and recovery remain in the respective wallets. Calls use a fixed allowlist, bounded payloads and same-origin checks. Log out of other users' sessions and stop the service after use.

## Build and test

Run `npm ci`, `npm test`, and `npm run build`. The build bundles src/workspace.jsx, synchronizes site/ and creates _pages/. Commit the generated files and both site copies. The inherited chart and trading shell are compiled assets. Changes to their interface adapter are in assets/app-Gm2vq2NY.js. The new ledger, session, wallet and rule modules are maintained in src/.

Run `python tests/browser.py` with Playwright and Chrome for injected-wallet rejection checks. Run `python tests/svm.py` in a separate environment with solders 0.29.0 for signed, isolated SOL and Token-2022 transfers. Local fixtures never authorize live trading. The browser tests may read live public prices.

Review release health separately for public RPC, provider accounts, Classic uptime, and installed wallet services. A passing build does not establish mainnet settlement, independent custody, an external security audit or provider availability.

## Live contract address

The homepage reads identity.json from the solcove-live branch while the tab is visible. Publishing a new address does not rebuild Pages. The public script contains no write credential. Verify the full project mint independently before publishing. SOLC is a separate asset.

Run the following from a trusted checkout with GitHub CLI authenticated to an account with write access to cianmanrun/solc.

- Check the current value with `node scripts/publish-ca.mjs --check`.
- Publish with `node scripts/publish-ca.mjs FULL_SOLCOVE_MINT`.
- Clear to TBA with `node scripts/publish-ca.mjs --clear`.
- Test propagation without changing the address with `node scripts/publish-ca.mjs --probe`.

The publisher checks address formatting, rejects the SOLC market mint, uses the previous file SHA for concurrent write protection and verifies delivery independently. It does not establish mint ownership. After an update, check the live address in a browser. The publisher sends only a revision number to a public ntfy.sh event stream. Public visitors connect to this service for refresh hints. No address, URL or script from that stream is trusted. Clients query the fixed GitHub repository directly on load, resume and receipt of a newer revision. If the stream is blocked, visible tabs check every two minutes. GitHub raw content is a fallback for API outages or rate limits and can lag for several minutes. The publisher reports both GitHub readback and signal status. Neither guarantees a fixed propagation time for every visitor.
