# Native app rules (AX)

These rules were tested on this computer with the `AX` and `GUI` tools. Where they differ from the general guidance above, follow these. They will be rebuilt once more native apps have been tested; for now they hold only what was observed.

- **Use `AX` for input and clicks.** `AX` input is delivered only to the target app. `GUI` input goes to whichever app is in front, so do not use it for input: someone may be using the computer at the same time.
- **Do not launch apps.** The apps the skill needs are already open. Find a window by app name and window title.
- **Before sending keys, `observe` the window and `activate` it.** Otherwise the call is rejected with `state_unavailable during precondition`.
- **`observe` always needs `window_ref` (or `app`).** With `root` alone it is rejected with `observe needs app or window_ref`. Example: `{"mode":"observe","window_ref":"w1","root":"r12"}`.
- **If `click` is rejected with `has no clickable frame`,** the element is scrolled out of view. In one `act` send `activate`, `keypress PAGEDOWN` and `{"type":"wait","settle":true}`; press the element in the **next** `act`. Scrolling and pressing in the same `act` is rejected again. Use `PAGEUP` if it is above. This is scrolling, not a retry of a failed step.
- **If input is not reflected,** `activate` the window and retry once. If it still fails, stop and report where.
- **After input, read the screen again** to confirm the value before moving on.
- **In a native table, a row shows only its first cell until it is selected.** An unselected row appears as one `listitem` named after its first cell. `click` the row; the diff then lists every cell of that row in column order. Read the column headers from the header buttons of the same table. Do this for each row you need.
- **Read table values row by row.** `find` on cells returns them grouped by column, which misaligns rows. `observe` the window that holds the table, pair values on the same row, and check the column headers.
- **If a new window or menu looks empty right after it opens,** `observe` it once more; the tree can fill in late. If an `observe` result contains `/omitted`, part of it was left out; look for the item with `find`.
