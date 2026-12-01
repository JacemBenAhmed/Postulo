# Postulo browser extension

One click on any job offer → Postulo opens **New application** with the page's link. Postulo reads
the offer from the link (most job boards and career pages publish it as structured data) and the AI
fills in the company, role and requirements. If you select the job text first, that text is used
instead — useful on sites that block automatic reading, such as LinkedIn.

Also available from the right-click menu: *Save this job to Postulo* (on a page, a selection or a link).

## Install (Chrome, Edge, Brave, Arc)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** → choose this `extension/` folder.
3. If Postulo does not run on `http://localhost:5173`, open the extension's **Options** and set its address.

Other browsers (Firefox, Safari): use the bookmarklet below.

## Without installing anything: bookmarklet

Postulo shows a bookmarklet you can copy on the **New application** page (*Save jobs in one click*).

## Privacy

The extension sends nothing anywhere by itself. It only opens a Postulo tab with the page address
(and your selection) in the URL. It reads a page only when you click its button.
