# Verity front-end mockup

Extract the whole ZIP. Open index.html in a modern browser. Select a demo profile below the login form, then press Log in. For the approved Home screen, choose Kenneth (Owner) and open Pulo Home PH. Select the account at the bottom of the sidebar to log out.

For the same setup used in testing, serve this directory on localhost. If Python 3 is available, run `python3 -m http.server 8080 --bind 127.0.0.1` here and open http://127.0.0.1:8080/ in a browser. Stop it with Control-C. Browser policies for local files vary. Use localhost for signup and shared state across pages.

## Where to look

- **Home** has three time ranges, actionable alerts, sortable product figures and payments. Expand the daily brief below Payments for the checklist, sales breakdown, couriers and ads.
- **All tools** includes the full owner directory. Store analytics opens the original standalone reporting demo with its own sample data, charts, exports, order tools and CSV importer. Use Owner home to return.
- **Ask Verity** searches workspace pages. Use Ctrl K or Command K. On a phone, use the menu at the top. Swipe horizontally inside wide data tables.
- **Staff** handles orders, chats, packing, inventory and shipments. **Partner** reviews accounts and approves eligible withdrawals. **Verity team** opens platform administration.

Use fictional information only. Sign-in, permissions, messages, payments, proofs, integrations and AI are demonstrations. No real accounts or external services are connected. Some changes are stored in this browser and others reset on reload. Clear site data for the dedicated preview origin to start over. The approved store summary uses homewares. Some original scenarios use beauty products and historic periods.

All runtime files are local. No build or installation is required. Shared appearance lives in theme.css. Home uses home.css and home.js. See design-qa.md for coverage and limitations.
