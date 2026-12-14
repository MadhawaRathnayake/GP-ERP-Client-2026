import { ImageIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import type { ReactNode } from "react"
import { useNavigate, useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailSkeleton } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { PagedList, type PagedColumn } from "@/components/PagedList"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useListParams } from "@/lib/listParams"
import { useWarehouses } from "@/pages/Admin/api"
import { useCategories } from "@/pages/Categories/api"

import { AdjustStockButton } from "./AdjustStockButton"
import { useDeleteProduct, useProduct, useStockMovements, useUpdateProduct } from "./api"
import { ProductUnits } from "./ProductUnits"
import { stockMovementKindLabels, type Product, type StockMovement, type StockMovementKind } from "./types"

const trackingLabels = { quantity: "Quantity (counted only)", serial: "Serial number (every unit)" }

const externalLink = (url: string | null) =>
  url ? (
    <a href={url} target="_blank" rel="noreferrer" className="break-all underline underline-offset-4">
      {url}
    </a>
  ) : (
    "—"
  )

export function ProductPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const format = useFormat()
  const { data: product, isPending, isError, error } = useProduct(id)
  const categories = useCategories()
  const deleteProduct = useDeleteProduct()
  const updateProduct = useUpdateProduct()

  if (isPending || isError) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to="/products" label="Products" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading product" /> : <QueryError error={error} />}
      </div>
    )
  }

  const category = categories.data?.find((item) => item.id === product.categoryId)
  // The server refuses deleting a product that still holds stock; the dialog says so before anyone tries.
  const onHand = product.stockOnHand.reduce((sum, level) => sum + level.onHand, 0)
  const holdsStock = onHand > 0 || product.stockInTransit > 0
  const details: [string, ReactNode][] = [
    ["SKU", product.sku],
    ["Title", product.title],
    ["Description", <span className="whitespace-pre-line">{product.description ?? "—"}</span>],
    ["Category", category ? `${category.name}${category.isDeleted ? " (deleted)" : ""}` : product.categoryId],
    ["Manufacturer", product.manufacturer ?? "—"],
    ["Warranty", formatWarranty(product.warrantyMonths)],
    ["Country of origin", product.countryOfOrigin ?? "—"],
    ["Available stock", product.stockAvailable],
    ["Cost", format.money(product.cost)],
    ["Price", format.money(product.price)],
    // Its own rate counts only when Company settings say each product has its own (quotation and invoice lines).
    ["Own VAT rate", product.vatRate === null || product.vatRate === undefined ? "None (the company's rate)" : `${product.vatRate}%`],
    ["Tracking", trackingLabels[product.trackingType]],
    ["Slug", product.slug ?? "—"],
    ["Document", externalLink(product.documentUrl)],
    ["Additional info", <span className="whitespace-pre-line">{product.additionalInfo ?? "—"}</span>],
    ["Status", product.isDeleted ? <span className="text-destructive">Deleted</span> : "Active"],
    ["Product ID", product.id],
    ["Created", format.dateTime(product.createdAt)],
    ["Modified", product.modifiedAt ? format.dateTime(product.modifiedAt) : "—"],
  ]

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to="/products" label="Products" />
        <div className="flex items-center gap-2">
          {can("PRODUCTS.EDIT") && (
            <TopBarButton to={`/products/${product.id}/edit`} icon={PencilIcon} label="Edit" />
          )}
          {!product.isDeleted
            ? can("PRODUCTS.DELETE") && (
                <Dialog>
                  <DialogTrigger asChild>
                    <TopBarButton tone="danger" icon={Trash2Icon} label="Delete" />
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Delete {product.sku}?</DialogTitle>
                      <DialogDescription>
                        {holdsStock
                          ? `It still has ${onHand} on hand${product.stockInTransit > 0 ? ` and ${product.stockInTransit} in transit` : ""}. Adjust its stock to 0 first, then delete it.`
                          : "It is hidden from the products list and keeps its history. You can restore it from this page."}
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                      </DialogClose>
                      <Button
                        variant="destructive"
                        disabled={holdsStock || deleteProduct.isPending}
                        onClick={() =>
                          deleteProduct.mutate(product.id, { onSuccess: () => navigate("/products", { replace: true }) })
                        }
                      >
                        {deleteProduct.isPending ? "Deleting…" : "Delete product"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )
            : can("PRODUCTS.EDIT") && (
                <TopBarButton
                  icon={RotateCcwIcon}
                  label="Restore"
                  disabled={updateProduct.isPending}
                  onClick={() => updateProduct.mutate({ id: product.id, isDeleted: false })}
                />
              )}
          {can("PRODUCTS.ADJUST_STOCK") && !product.isDeleted && <AdjustStockButton product={product} />}
        </div>
      </TopBarActions>
      <h1 className="text-2xl font-semibold uppercase">Product {product.sku}</h1>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.title} className="w-full object-contain" />
        ) : (
          <div className="flex aspect-square w-full items-center justify-center rounded-md border border-dashed text-muted-foreground">
            <ImageIcon className="size-10" />
          </div>
        )}
        <div className="space-y-4">
          <dl className="border-t">
            {details.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(8rem,14rem)_1fr] gap-4 border-b px-2 py-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <ProductStock product={product} />
          {product.trackingType === "serial" && <ProductUnits product={product} />}
        </div>
      </div>
      <StockMovements product={product} />
    </div>
  )
}

// The warehouse's name, from the cached warehouses list.
function useWarehouseNames() {
  const { data: warehouses } = useWarehouses()
  return (id: number) => warehouses?.find((warehouse) => warehouse.id === id)?.name ?? "…"
}

// Where the product's stock is (warehouses plan §3): on the shelves of each warehouse, what of it is sold and waiting
// for its delivery note or reserved on a stock transfer, and what can still be sold. Stock in transit is on no shelf
// until a warehouse receives it.
function ProductStock({ product }: { product: Product }) {
  const warehouseName = useWarehouseNames()
  const rows: [string, number][] = [
    ...product.stockOnHand.map((level): [string, number] => [`On hand in ${warehouseName(level.warehouseId)}`, level.onHand]),
    ...(product.stockOnHand.length === 0 ? [["On hand", 0] as [string, number]] : []),
    ["Committed: sold, not yet issued on a delivery note", -product.stockCommitted],
    ...product.stockOnHand
      .filter((level) => level.reserved > 0)
      .map((level): [string, number] => [`Reserved on transfers from ${warehouseName(level.warehouseId)}`, -level.reserved]),
  ]

  return (
    <section className="space-y-3 rounded-md border p-4">
      <h2 className="font-semibold">Stock</h2>
      <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
        <dt className="border-t pt-1 font-medium">Available to sell</dt>
        <dd className="border-t pt-1 text-right font-medium tabular-nums">{product.stockAvailable}</dd>
        {product.stockInTransit > 0 && (
          <>
            <dt className="text-muted-foreground">In transit on stock transfers</dt>
            <dd className="text-right tabular-nums">{product.stockInTransit}</dd>
          </>
        )}
      </dl>
    </section>
  )
}

// Every change of the product's stock, newest first, paged on the server (?page= and ?size= in the URL). Reloads
// when live stock reports a change.
function StockMovements({ product }: { product: Product }) {
  const format = useFormat()
  const warehouseName = useWarehouseNames()
  const list = useListParams()
  const movements = useStockMovements(product, list.page, list.limit)

  const columns: PagedColumn<StockMovement>[] = [
    { id: "date", header: "Date", cell: (movement) => format.dateTime(movement.createdAt) },
    { id: "kind", header: "Movement", cell: (movement) => stockMovementKindLabels[movement.kind] },
    {
      id: "warehouse",
      header: "Warehouse",
      cell: (movement) => (movement.warehouseId === null ? "—" : warehouseName(movement.warehouseId)),
    },
    {
      id: "quantity",
      header: "Change",
      className: "text-right tabular-nums",
      cell: (movement) => (movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity),
    },
    {
      id: "balance",
      header: "After",
      className: "text-right tabular-nums",
      cell: (movement) => `${movement.balanceAfter} ${balanceLabel(movement)}`,
    },
    { id: "reference", header: "Document", cell: (movement) => <MovementSource movement={movement} /> },
    {
      id: "remarks",
      header: "Remarks",
      cell: (movement) => <div className="max-w-72 whitespace-normal">{movement.remarks ?? "—"}</div>,
    },
    { id: "by", header: "By", cell: (movement) => movement.creator?.name ?? "—" },
  ]

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Stock movements</h2>
      <PagedList query={movements} params={list} columns={columns} label="stock movements" getKey={(movement) => movement.id} />
    </section>
  )
}

// Which figure balanceAfter is (server stock.service.ts, shownFigure): on hand when the movement changed it, else
// available, else reserved. These kinds leave on hand alone; the others change it (old imports had no warehouse yet).
const balanceOf: Partial<Record<StockMovementKind, string>> = {
  committed: "available",
  released: "available",
  reserved: "available",
  unreserved: "available",
  reservedForInvoice: "reserved",
  unreservedForInvoice: "reserved",
}
const balanceLabel = (movement: StockMovement) => balanceOf[movement.kind] ?? (movement.warehouseId === null ? "available" : "on hand")

// The document that moved the stock: a link to its invoice or GRN, else its number (a stock adjustment's).
function MovementSource({ movement }: { movement: StockMovement }) {
  if (movement.invoiceId !== null) {
    return (
      <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${movement.invoiceId}`}>
        {movement.reference ?? "Invoice"}
      </DocumentLink>
    )
  }
  if (movement.goodsReceivedNoteId !== null) {
    return (
      <DocumentLink permission="GOODS_RECEIVED_NOTES.VIEW" to={`/goods-received-notes/${movement.goodsReceivedNoteId}`}>
        {movement.reference ?? "GRN"}
      </DocumentLink>
    )
  }
  return movement.reference ? <span className="font-mono">{movement.reference}</span> : "—"
}

// 120 → "10 years", 18 → "18 months"
function formatWarranty(months: number) {
  if (months === 0) return "None"
  if (months % 12 === 0) return `${months / 12} ${months === 12 ? "year" : "years"}`
  return `${months} ${months === 1 ? "month" : "months"}`
}
