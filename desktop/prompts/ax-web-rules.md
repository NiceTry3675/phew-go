# Web pages through AX

These rules apply only when the browser tools are not attached and a web page in Google Chrome has to be operated through `AX`. They were tested on this computer.

- **Text fields on a page:** `type` into the field (by ref), then `keypress ENTER` to submit. Korean text goes in.
- **Chrome address bar:** do not use `type`; the characters show but are not recognised as input. If you must change the address, send one `keypress` per character and then `ENTER`, without `https://`, at most 64 keys per call. Prefer links and buttons inside the page.
- **Dropdowns (`combobox`):** do not use `set_value` or arrow keys; the value does not stick or the wrong option is chosen. `click` the dropdown and, in the same `act`, `{"type":"wait","settle":true}`. The result then lists the options separately as `menuitem "name" [ref=…]` (the ones with a ref, not the `addressable=false` ones directly under the dropdown). In the next `act`, `click` that option, `wait` again, and check that the dropdown's `/value` changed. If no option with a ref is shown, `observe` once more. Handle one dropdown at a time.
- **Links that `find` does not return or that do not respond to `click`:** `activate` the window, move focus to the link with `keypress TAB`, and open it with `keypress ENTER`. Confirm the move by the window title.
