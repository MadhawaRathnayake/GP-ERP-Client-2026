import { CopyIcon, EllipsisIcon, ImageIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailSkeleton, Empty } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { PagedList, type PagedColumn } from "@/components/PagedList"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useListParams } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useWarehouses } from "@/pages/Admin/api"
import { useCategories } from "@/pages/Categories/api"
import { AdjustStockButton, PendingStockAdjustments } from "./AdjustStockButton"
import { useDeleteProduct, useProduct, useStockMovements, useUpdateProduct } from "./api"
import { ProductUnits } from "./ProductUnits"
import { stockMovementKindLabels, type Product, type StockMovement, type StockMovementKind } from "./types"

// 120 → "10 years", 18 → "18 months"
function formatWarranty(months: number) {
  if (months === 0) return "None"
  if (months % 12 === 0) return `${months / 12} ${months === 12 ? "year" : "years"}`
  return `${months} ${months === 1 ? "month" : "months"}`
}

const trackingLabels = { quantity: "Quantity (counted only)", serial: "Serial number (every unit)" }
// The same frosted button as the supplier and customer pages' header.
const glass = "h-10 rounded-xl border border-foreground/10 bg-card/60 px-3 shadow-xs hover:bg-card"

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

export function ProductPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const format = useFormat()
  const { data: product, isPending, isError, error } = useProduct(id)
  const categories = useCategories()
  const deleteProduct = useDeleteProduct()
  const updateProduct = useUpdateProduct()
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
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

  const canDelete = !product.isDeleted && can("PRODUCTS.DELETE")

  const canRestore = product.isDeleted && can("PRODUCTS.EDIT")

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <TopBarActions>
        <BackButton to="/products" label="Products" />
        {can("PRODUCTS.ADJUST_STOCK") && !product.isDeleted && <AdjustStockButton product={product} />}
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border bg-card px-2 py-1 font-mono text-xs font-medium">{product.sku}</span>
            {category && (
              <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {category.name}
                {category.isDeleted && " (deleted)"}
              </span>
            )}
            {product.trackingType === "serial" && (
              <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Serial numbers</span>
            )}
            {product.isDeleted && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                <span className="size-1.5 rounded-full bg-destructive" />
                Deleted
              </span>
            )}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight break-words">{product.title}</h1>
          <p className="text-sm text-muted-foreground">
            {[product.manufacturer, product.countryOfOrigin].filter(Boolean).join(" · ")}
            {(product.manufacturer || product.countryOfOrigin) && " · "}
            Product since {format.date(product.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canRestore && (
            <Button
              variant="outline"
              className={glass}
              disabled={updateProduct.isPending}
              onClick={() => updateProduct.mutate({ id: product.id, isDeleted: false })}
            >
              <RotateCcwIcon />
              Restore
            </Button>
          )}
          {canDelete && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className={cn(glass, "w-10 px-0")} aria-label="More actions">
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2Icon />
                  Delete product
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {can("PRODUCTS.EDIT") && (
            <Button variant="strong" className="h-10 px-4" asChild>
              <Link to={`/products/${product.id}/edit`}>
                <PencilIcon />
                Edit
              </Link>
            </Button>
          )}
        </div>
      </div>
      <PendingStockAdjustments product={product} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          <Section title="Product">
            <Row label="SKU" copy={product.sku}>
              <span className="font-mono">{product.sku}</span>
            </Row>
            <Row label="Title" copy={product.title}>
              {product.title}
            </Row>
            <Row label="Description">{product.description && <span className="whitespace-pre-line">{product.description}</span>}</Row>
            <Row label="Category">{category ? `${category.name}${category.isDeleted ? " (deleted)" : ""}` : product.categoryId}</Row>
            <Row label="Manufacturer">{product.manufacturer}</Row>
            <Row label="Country of origin">{product.countryOfOrigin}</Row>
          </Section>
          <Section title="Pricing">
            <Row label="Price" copy={String(product.price)}>
              <span className="tabular-nums">{format.money(product.price)}</span>
            </Row>
            <Row label="Cost">
              <span className="tabular-nums">{format.money(product.cost)}</span>
            </Row>
            {/* Its own rate counts only when Company settings say each product has its own (quotation and invoice lines). */}
            <Row label="Own VAT rate">{product.vatRate === null || product.vatRate === undefined ? "None (the company's rate)" : `${product.vatRate}%`}</Row>
          </Section>
          <Section title="Warranty and tracking">
            <Row label="Warranty">{formatWarranty(product.warrantyMonths)}</Row>
            <Row label="Tracking">{trackingLabels[product.trackingType]}</Row>
          </Section>
          <Section title="Website and documents">
            <Row label="Slug" copy={product.slug}>
              {product.slug && <span className="font-mono">{product.slug}</span>}
            </Row>
            <Row label="Document" copy={product.documentUrl}>
              {product.documentUrl && (
                <a href={product.documentUrl} target="_blank" rel="noreferrer" className="break-all text-primary hover:underline">
                  {product.documentUrl}
                </a>
              )}
            </Row>
            <Row label="Additional info">{product.additionalInfo && <span className="whitespace-pre-line">{product.additionalInfo}</span>}</Row>
          </Section>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Product ID <span className="font-mono">{product.id}</span>
            {can("PRODUCT_SYNC.VIEW") && (
              <>
                {" · "}
                <Link to={`/admin?section=product-sync&tab=history&sku=${encodeURIComponent(product.sku)}`} className="text-primary hover:underline">
                  History from Contentful
                </Link>
              </>
            )}
            <br />
            Created {format.dateTime(product.createdAt)}
            <br />
            {product.modifiedAt ? `Last changed ${format.dateTime(product.modifiedAt)}` : "Not changed since"}
          </p>
        </div>
        <div className="space-y-6">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.title} className="aspect-square w-full rounded-xl border bg-white object-contain p-2" />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-dashed text-muted-foreground">
              <ImageIcon className="size-10" />
            </div>
          )}
          <ProductStock product={product} />
        </div>
      </div>
      {product.trackingType === "serial" && <ProductUnits product={product} />}
      <StockMovements product={product} />
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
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
              onClick={() => deleteProduct.mutate(product.id, { onSuccess: () => navigate("/products", { replace: true }) })}
            >
              {deleteProduct.isPending ? "Deleting…" : "Delete product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Section and Row as `components/DetailRows.tsx`, but a value may wrap (break-words).
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      <dl className="divide-y border-y">{children}</dl>
    </section>
  )
}

// One detail: the label on the left, the value (or a dash) on the right, and a Copy button for values people paste
// into emails and other systems.
function Row({ label, copy, children }: { label: string; copy?: string | null; children: ReactNode }) {
  const empty = children === null || children === undefined || children === false || children === ""

  return (
    <div className="grid gap-1 py-2.5 text-sm sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2 break-words">
        {empty ? <Empty /> : children}
        {!empty && copy && (
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground"
            aria-label={`Copy ${label.toLowerCase()}`}
            onClick={() =>
              navigator.clipboard.writeText(copy).then(
                () => toast.success(`${label} copied`),
                () => toast.error("Couldn't copy. Select the text and copy it instead."),
              )
            }
          >
            <CopyIcon />
          </Button>
        )}
      </dd>
    </div>
  )
}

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
    <section>
      <h2 className="mb-1.5 text-sm font-semibold">Stock</h2>
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 border-y py-2.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
        <dt className="border-t pt-1.5 font-semibold">Available to sell</dt>
        <dd className="border-t pt-1.5 text-right text-base font-semibold tabular-nums">{product.stockAvailable}</dd>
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
    <section>
      <h2 className="mb-1.5 text-sm font-semibold">Stock movements</h2>
      <PagedList query={movements} params={list} columns={columns} label="stock movements" getKey={(movement) => movement.id} />
    </section>
  )
}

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
