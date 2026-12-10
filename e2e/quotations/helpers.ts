import { expect, type Page } from "@playwright/test"

// Every quotation a test saves carries this note, so test records are easy to tell apart from real ones.
export const TEST_NOTE = "E2E test, not a real quotation"

// Fills the smallest valid quotation: the first customer, sales manager and product in the pickers.
export async function fillMinimalQuotation(page: Page) {
  await page.getByRole("button", { name: "Customer", exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Select", exact: true }).first().click()

  await page.getByLabel("Sales manager").click()
  await page.getByRole("option").first().click()

  await page.getByRole("button", { name: "Add products" }).first().click()
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click()
  await page.keyboard.press("Escape")

  await page.getByLabel("Notes").fill(TEST_NOTE)
}

// Creates a quotation through the form and leaves the page on it. Returns its number.
export async function createQuotation(page: Page) {
  await page.goto("/quotations/create")
  await fillMinimalQuotation(page)
  await page.getByRole("button", { name: "Create", exact: true }).first().click()
  await expect(page).toHaveURL(/\/quotations\/\d+$/)
  const heading = page.getByRole("heading", { name: /^Quotation / })
  await expect(heading).toBeVisible()
  return (await heading.innerText()).replace(/^Quotation\s+/, "").split(" ")[0]
}

// Presses a top-bar action, then the same button in its "Are you sure?" dialog.
export async function confirmAction(page: Page, label: string) {
  await page.getByRole("button", { name: label, exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: label, exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
}
