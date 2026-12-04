import type { ReactNode } from "react"

import { useMasterData, type MasterList } from "@/app/masterData"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"

interface RequireMasterDataProps {
  // The master data the page's form picks from.
  lists: readonly MasterList[]
  children: ReactNode
}

// Route guard for create and edit pages: the form opens only once the master data it needs is loaded from the server,
// so nobody fills in a form against an empty or half-loaded customer or product list. Until then, PageLoader.
export function RequireMasterData({ lists, children }: RequireMasterDataProps) {
  const { ready, error } = useMasterData(lists)
  if (error) return <QueryError error={error} />
  if (!ready) return <PageLoader />
  return children
}
