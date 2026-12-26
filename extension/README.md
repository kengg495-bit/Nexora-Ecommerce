# Verity Courier Helper (Chrome extension)

Fills the J&T Express Philippines booking form from a Verity order. A person checks it and submits it.

## Install (free, computer only)
1. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
2. Click **Load unpacked** and pick this `extension` folder.
3. Reload the Verity tab.

## Use
1. Orders board, **To pack and ship**: click **Book in J&T**. Verity already has the sender, weight and value, from the shipping details the owner answered once (Settings). **Change** edits them for one parcel.
2. Click **Open J&T, filled in**. J&T opens, fills itself and stops at step 3.
3. Check it, choose pick-up or drop-off, tick the terms and book it yourself.
4. Put the tracking number in the Verity box, click **Send to Verity**, then **Save tracking** in Verity.

If something is missing (for example the street), it stops at that step and says what to fix.
Without the extension (or on a phone), the button copies the buyer's details and opens J&T.

## Limits and privacy
- It presses "Next step" on steps 1 and 2 only, never the last one that books the parcel. It does not read J&T passwords or call J&T's API.
- COD needs J&T's "Apply for COD" approval on the account. The box warns when COD could not be set.
- Buyer details are kept in memory only and removed when the J&T tab closes. Your sender details are saved in your Verity account, where your team can read them to book parcels. Until the owner saves them, what you type is remembered in this browser only.
- If J&T changes its page, the filling can stop working (`jt.js`). This is a stopgap until we have J&T's API.
