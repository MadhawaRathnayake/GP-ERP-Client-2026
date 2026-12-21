import { useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { newRequestKey } from "@/lib/http"
import { useReceiveGoods, useStockTransfer } from "./api"
import { TransferBatchForm } from "./StockTransferShipmentPage"

// Receiving goods in the destination, on the warehouse's phone (Zebra TC21) or a computer: how many of each line
// arrived. Several shipments may arrive together; the transfer stays open until everything sent has been received.
export function StockTransferReceiptPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const transfer = useStockTransfer(id)
  const [requestKey] = useState(newRequestKey)
  const receive = useReceiveGoods(requestKey)

  if (transfer.isPending) return <PageLoader />

  if (transfer.isError) return <QueryError error={transfer.error} />

  return (
    <TransferBatchForm
      mode="receive"
      transfer={transfer.data}
      pending={receive.isPending}
      onSave={(batch, saved) =>
        receive.mutate(batch, {
          onSuccess: () => {
            saved()
            navigate(`/stock-transfers/${id}`, { replace: true })
          },
        })
      }
    />
  )
}
