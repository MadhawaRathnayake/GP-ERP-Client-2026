import { test, expect } from "@playwright/test"

// Read only: opens an existing quotation's PDF.
test.describe("Sales person: sends the quotation PDF to the customer", () => {
  test("previews the PDF", async ({ page }) => {
    await page.goto("/quotations")
    await page.getByRole("row").nth(1).click()
    await page.getByRole("button", { name: /^Preview/ }).click()
    await expect(page.getByRole("dialog").getByText("As it prints and downloads.")).toBeVisible()
    await page.keyboard.press("Escape")
  })

  test("downloads the PDF", async ({ page }) => {
    await page.goto("/quotations")
    await page.getByRole("row").nth(1).click()
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: /^Download/ }).click()
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
  })
})
