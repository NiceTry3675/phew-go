# Browser channel rules

Web pages in Google Chrome are operated through the `browser` tools (Playwright), which act on the page itself. These rules were tested on this computer; where they differ from general guidance, follow these.

- **Use the `browser` tools for everything inside a web page.** If `AX` and `GUI` are also attached, they are for native apps only; do not use them on Chrome.
- **Start with `browser_navigate` to the start URL given below.** It opens in a tab this run controls. Work only in that tab; do not touch the user's other tabs.
- **Action results do not contain the page.** After `browser_click`, `browser_select_option`, `browser_fill_form` and the like, the result only links to a snapshot file you cannot read. To see the page, call `browser_snapshot`, or use the chained call below.
- **Chain the steps you already know into one `browser_run_code_unsafe` call, and return the part of the page you need.** One call can choose options, press buttons, move to another screen and read the result. Address elements by role and name or by label, using names you saw in a snapshot. Always pass `exact: true` (`getByLabel('주', { exact: true })`, `getByRole('button', { name: '조회', exact: true })`); without it a short name matches several elements and the whole call fails. Example:

  ```js
  async (page) => {
    await page.getByLabel('프로젝트').selectOption('고객 포털 개편');
    await page.getByRole('button', { name: '조회', exact: true }).click();
    return await page.locator('main').ariaSnapshot();
  }
  ```

  The returned text has no refs. That is fine: keep addressing elements by role and name in the next chained call. If the page has no `main` element, use `body`.
- **Fill a form in one call.** Either `browser_fill_form` with all fields (text fields, radio buttons, checkboxes and dropdowns; give a dropdown the option's visible text), or the chained call with `fill`, `selectOption` and `check`. Press the save button in the same chained call only if the skill says to save without reviewing; otherwise read the form back first.
- **Tables:** read values row by row and check the column headers. Do not guess a value that is not in what you read.
- **Do not take screenshots** unless the page text lacks what you need.
- **If a chained call fails,** the error names the step. Call `browser_snapshot`, then continue from that step. Do not repeat steps that already took effect, especially a save. If the same step fails twice, stop and report where.
