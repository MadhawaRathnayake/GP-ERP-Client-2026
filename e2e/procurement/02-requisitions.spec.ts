import { test, expect } from "@playwright/test"

import { api } from "../super-admin/helpers.ts"
import { asDirector, createRequisition, giveReason, procurementState, requisitionOf } from "./helpers.ts"

test.use({ storageState: procurementState })

// SP-10, SP-11, SP-13, SP-14, SP-15, SP-18, SP-X1, SP-X2, SP-R1. The Procurement Team may cancel (e2e/accounts.ts gives INTERNAL_REQUISITIONS.CANCEL), with the Director deciding.
test.describe("Procurement Team: internal requisitions", () => {
  test("raises a local IR and changes it while pending; can't approve or reject it", async ({ page }) => {
    const id = await createRequisition(page, { quantity: 5 })
    const saved = await requisitionOf(page, id)
    expect(saved.status).toBe("pending")
    expect(saved.isInternational).toBe(false)
    expect(saved.items[0]!.quantity).toBe(5)

    for (const label of ["Approve", "Approve & create purchase order", "Reject"]) {
      await expect(page.getByRole("button", { name: label, exact: true })).toHaveCount(0)
      await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0)
    }
    expect((await api(page).post(`/internal-requisitions/${id}/approve`, {})).status()).toBe(403)
    expect((await api(page).post(`/internal-requisitions/${id}/reject`, { reason: "Test" })).status()).toBe(403)

    await page.getByRole("link", { name: "Edit", exact: true }).click()
    await page.getByRole("textbox", { name: "Order qty" }).fill("8")
    await page.getByRole("button", { name: "Save changes", exact: true }).first().click()
    await expect(page).toHaveURL(new RegExp(`/internal-requisitions/${id}$`))
    expect((await requisitionOf(page, id)).items[0]!.quantity).toBe(8)
  })

  test("raises an international IR", async ({ page }) => {
    const id = await createRequisition(page, { international: true })
    const saved = await requisitionOf(page, id)
    expect(saved.status).toBe("pending")
    expect(saved.isInternational).toBe(true)
  })

  test("the Director rejects with a reason; the member edits and resubmits", async ({ page, browser }) => {
    const id = await createRequisition(page, { quantity: 20 })
    const reason = "Order 10 for now, the warehouse is full"
    await asDirector(browser, async (director) => {
      await director.goto(`/internal-requisitions/${id}`)
      await giveReason(director, "Reject", reason)
    })
    expect((await requisitionOf(page, id)).status).toBe("rejected")

    await page.reload()
    await expect(page.getByText(reason)).toBeVisible()
    await page.getByRole("link", { name: "Edit & resubmit", exact: true }).click()
    await page.getByRole("textbox", { name: "Order qty" }).fill("10")
    await page.getByRole("button", { name: "Save & resubmit", exact: true }).first().click()
    await expect(page).toHaveURL(new RegExp(`/internal-requisitions/${id}$`))

    const resubmitted = await requisitionOf(page, id)
    expect(resubmitted.status).toBe("pending")
    expect(resubmitted.items[0]!.quantity).toBe(10)
    expect(resubmitted.approvals.some((one) => one.decision === "rejected" && one.reason === reason)).toBe(true)
  })

  test("refuses an IR with no lines or a quantity of 0, and edits once approved", async ({ page, browser }) => {
    const id = await createRequisition(page)
    const { supplierId, items } = await requisitionOf(page, id)
    const product = items[0]!.productId
    expect((await api(page).post("/internal-requisitions", { supplierId, items: [] })).status()).toBe(400)
    expect((await api(page).post("/internal-requisitions", { supplierId, items: [{ productId: product, quantity: 0 }] })).status()).toBe(400)

    // The international kind has an Approve button on screen.
    const international = await createRequisition(page, { international: true })
    await asDirector(browser, async (director) => {
      await director.goto(`/internal-requisitions/${international}`)
      await director.getByRole("button", { name: "Approve", exact: true }).click()
      await director.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click()
      await expect(director.getByRole("dialog")).toBeHidden()
    })
    expect((await requisitionOf(page, international)).status).toBe("approved")
    await page.goto(`/internal-requisitions/${international}`)
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0)
    const edit = await api(page).patch(`/internal-requisitions/${international}`, { eta: null })
    expect(edit.status()).toBe(409)
    expect(await edit.text()).toContain("INTERNAL_REQUISITION_NOT_EDITABLE")
  })
})
