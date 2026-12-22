import { CheckIcon, ClipboardListIcon, PackageIcon, ScanBarcodeIcon, Undo2Icon, XIcon } from "lucide-react"
import { useParams } from "react-router-dom"
import { useCan, useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { ApprovalHistory } from "@/components/ApprovalHistory"
import { ConfirmButton } from "@/components/ConfirmButton"
import { DetailCard, DetailSkeleton, Field } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { ReasonButton } from "@/components/ReasonButton"
import { StatusPill } from "@/components/StatusPill"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { useWarehouseName } from "@/pages/Admin/api"
import { useDecideStockAdjustment, useStockAdjustment } from "@/pages/Products/api"
import { changeWords, stockAdjustmentStatusLabels, stockAdjustmentStatusTones, type SavedStockAdjustment } from "@/pages/Products/types"
import type { UnitInput } from "@/pages/SerialItems/types"

// One stock adjustment: what was asked, by whom and why, and every decision on it. While it waits for approval an
// approver may approve or reject it, and the one who asked may cancel it; the server checks the same rules.
export function StockAdjustmentPage() {
  const can = useCan()
  const me = useMe()
  const format = useFormat()
  const { id = "" } = useParams()
  const decide = useDecideStockAdjustment()
  const { data, isPending, isError, error } = useStockAdjustment(Number(id))
  const warehouseName = useWarehouseName(data?.adjustment.warehouseId ?? null)

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/stock-adjustments" label="Stock adjustments" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading stock adjustment" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { adjustment, approvals } = data

  const isPendingAdjustment = adjustment.status === "pending"

  const isRequester = adjustment.creator !== null && me.data?.id === adjustment.creator.id

  const change = changeWords(adjustment)

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <TopBarActions>
        <BackButton to="/stock-adjustments" label="Stock adjustments" />
        {isPendingAdjustment && can("STOCK_ADJUSTMENTS.APPROVE") && (
          <ConfirmButton
            icon={CheckIcon}
            label="Approve"
            title="Approve this stock adjustment?"
            description={`${change}${warehouseName ? ` in ${warehouseName}` : ""}. Stock changes as soon as it's approved.`}
            primary
            pending={decide.isPending}
            onConfirm={(close) => decide.mutate({ id: adjustment.id, action: "approve" }, { onSuccess: close })}
          />
        )}
        {isPendingAdjustment && can("STOCK_ADJUSTMENTS.REJECT") && (
          <ReasonButton
            icon={XIcon}
            label="Reject"
            title="Reject this stock adjustment?"
            description="Stock doesn't change. The reason is kept with the request."
            destructive
            pending={decide.isPending}
            onConfirm={(reason, close) => decide.mutate({ id: adjustment.id, action: "reject", reason }, { onSuccess: close })}
          />
        )}
        {isPendingAdjustment && isRequester && can("PRODUCTS.ADJUST_STOCK") && (
          <ConfirmButton
            icon={Undo2Icon}
            label="Cancel request"
            title="Cancel this stock adjustment?"
            description="Stock doesn't change, and nobody can approve it any more."
            destructive
            pending={decide.isPending}
            onConfirm={(close) => decide.mutate({ id: adjustment.id, action: "cancel" }, { onSuccess: close })}
          />
        )}
      </TopBarActions>
      <div className="min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border bg-card px-2 py-1 font-mono text-xs font-medium">#{adjustment.id}</span>
          <StatusPill tone={stockAdjustmentStatusTones[adjustment.status]} dot>
            {stockAdjustmentStatusLabels[adjustment.status]}
          </StatusPill>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight break-words">
          {change} · {adjustment.product.sku}
        </h1>
        <p className="text-sm text-muted-foreground">
          Asked by {adjustment.creator?.name ?? "Unknown"} on {format.date(adjustment.createdAt)}
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <DetailCard title="Adjustment" icon={ClipboardListIcon} tone="blue">
            <Field label="Product">
              <DocumentLink permission="PRODUCTS.VIEW" to={`/products/${adjustment.product.id}`}>
                {adjustment.product.sku}
              </DocumentLink>
              <div className="text-sm text-muted-foreground">{adjustment.product.title}</div>
            </Field>
            <Field label="Warehouse">{warehouseName}</Field>
            <Field label="Change">{change}</Field>
            <Field label="Stock change">{stockChangeWords(adjustment.stockChange)}</Field>
            <Field label="Reason" wide>
              {adjustment.reason}
            </Field>
          </DetailCard>
          <SerialsCard adjustment={adjustment} />
        </div>
        <DetailCard title="Request" icon={PackageIcon} tone="amber" single>
          <Field label="Asked by">{adjustment.creator?.name ?? "Unknown"}</Field>
          <Field label="Asked on">{format.date(adjustment.createdAt)}</Field>
        </DetailCard>
      </div>
      <ApprovalHistory approvals={approvals} />
    </div>
  )
}

function stockChangeWords(stockChange: number) {
  if (stockChange === 0) return "None (serials given to stock already counted)"
  return stockChange > 0 ? `+${stockChange}` : `${stockChange}`
}

// The units an adjustment adds, registers or removes by serial.
function SerialsCard({ adjustment }: { adjustment: SavedStockAdjustment }) {
  const { add, register, remove } = adjustment.change

  const newUnits = add ?? register

  if (!newUnits && !remove) return null

  return (
    <DetailCard title={remove ? "Units removed" : add ? "Units added" : "Serials registered"} icon={ScanBarcodeIcon} tone="violet" single>
      {newUnits && <NewUnits units={newUnits} />}
      {remove && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-sm">
          {remove.map((unitId) => (
            <li key={unitId}>
              <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${unitId}`}>
                Unit #{unitId}
              </DocumentLink>
            </li>
          ))}
        </ul>
      )}
    </DetailCard>
  )
}

function NewUnits({ units }: { units: UnitInput[] }) {
  return (
    <ul className="divide-y text-sm">
      {units.map((unit) => (
        <li key={unit.serialNumber} className="flex flex-wrap gap-x-4 py-1.5">
          <span className="font-mono">{unit.serialNumber}</span>
          {unit.palletNumber && <span className="text-muted-foreground">Pallet {unit.palletNumber}</span>}
          {unit.accessories.length > 0 && (
            <span className="text-muted-foreground">
              Accessories: {unit.accessories.map((accessory) => accessory.serialNumber).join(", ")}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
