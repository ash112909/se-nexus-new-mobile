# SmartEquip ARA, iPhone: every scenario

The corrected iPhone build of 1015 (continued from 1013 and 1008), with every scenario. Generated from `../mobile` by `../_src/subset.mjs`; do not edit here.

| Branch | What is in it |
|---|---|
| B0 | Splash, sign in (pre-filled, wrong password shows the error), push permission after the first sign in, Home, menu, profile and locations (incl. Monterrey Branch, prices in MXN), sign out |
| B1 | Search by type: Parts, Fleet, Manuals, Orders, News & Bulletins, Knowledge Base; suggestions, results, no results; the keyboard command palette (Cmd+K or Ctrl+K) |
| B2 | Fleet view of the catalog, supplier and its own lines, machine, assembly group (list, diagram, image with callouts), part card (serial pricing, replaced, backordered with an alternate, published comments, branch currency), recommended parts |
| B3 | Cart by supplier and its actions (save as a shopping list, share, export), checkout, 1 PO per supplier, order history with filters incl. Cancelled, order tracking, reorder |
| B4 | Work orders by status and location, detail with parts and activity, find parts, cancel, create (validation), not found |
| B5 | Approval queue, detail, approve (creates the PO), return to the technician with a reason, all caught up |
| B6 | Notifications with filters, each row opens its record; notices (milestone, team visit) open their own page |
| B7 | Manuals library (Text, Scanned, Mixed; English and Spanish), PDF viewer at a section, download; Knowledge Base with recalls, bulletins, notices and how-to articles |
| B9 | Fleet: 28 units, partial serial search, status filter, location scope, asset detail; scan an asset tag (QR or barcode) |
| B10 | Shopping lists: quantity review that catches replaced, backordered and serial-priced parts, add all, create, edit, reorder, delete |
| B11 | Described-part search: words become filter chips; the filter bar (a work order fills equipment, serial and model); voice dictation (mobile only) |
| V1 | Fault to fix: a work order fault code opens its KB article; a step deep-links to the catalog filtered to the unit; the part is in the cart in 3 taps |
| V2 | Proactive maintenance: a shopping list prepared for 1 unit, adjusted by its service history, added to the cart in 1 action |
| V3 | Recall response: the recalled lot queried across the fleet, units grouped by fitted lot, 1 work order per unit created in 1 action |
| V4 | Global branch: Monterrey prices in MXN; a branch transfer costed against the supplier purchase; share of items sourced from own shelves |

Open `index.html` by double-click; it runs offline and needs nothing outside this folder. Press M for the presenter drawer: Back to root, and Play for B0, B1, B2, B3, B4, B5, B6, B7, B9, B10, B11, V1, V2, V3, V4. With a hardware keyboard (iPad), Cmd+K or Ctrl+K opens the command palette.

Every screen and state is in `screens/`, 1 subfolder per scenario (open `screens/index.html`), captured from this build by `../_src/subset-screens.mjs`.

Rebuild after changing the main mobile build, then recapture:

```bash
node _src/subset.mjs
node _src/subset-screens.mjs
```
