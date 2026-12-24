# Verity Courier Helper (Chrome extension)

Fills the J&T Express Philippines booking form from a Verity order. A person checks it and submits it.

## Install (free, computer only)
1. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
2. Click **Load unpacked** and pick this `extension` folder.
3. Reload the Verity tab.

## Use
1. Orders board, **To pack and ship**: click **Book in J&T**.
2. On the J&T page, click **Fill the form** in the Verity box. Check every step and submit it yourself.
3. Put the tracking number in the Verity box, click **Send to Verity**, then **Save tracking** in Verity.

Without the extension (or on a phone), **Book in J&T** copies the buyer's details and opens J&T. Paste them into J&T's own **Paste & Auto-fill** box.

## Limits and privacy
- It never presses "Next step" or submits. It does not read J&T passwords or call J&T's API.
- COD needs J&T's "Apply for COD" approval on the account. The box warns when COD could not be set.
- Buyer details are kept in memory only and removed when the J&T tab closes. Your sender details are saved on this computer only if you press **Remember my sender details**.
- If J&T changes its page, the filling can stop working (`jt.js`). This is a stopgap until we have J&T's API.
