import { useMe } from "@/app/auth"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { BranchFilter as BranchFilterState } from "@/lib/listParams"
import { useBranches } from "@/pages/Admin/api"

// The branch filter of a document list or overview: My branch (the default), All branches, or one other branch. Its
// state is useBranchFilter() (lib/listParams.ts), so the page reads the same choice to filter its rows.
export function BranchFilter({ filter }: { filter: BranchFilterState }) {
  const me = useMe().data
  const { data: branches } = useBranches()
  // A deleted branch has no documents (it can only be deleted while none was made there), so it isn't offered.
  const others = branches?.filter((branch) => !branch.isDeleted && branch.id !== me?.branch.id) ?? []

  return (
    <Select value={filter.value} onValueChange={filter.set}>
      <SelectTrigger className="w-56" aria-label="Branch">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="mine">My branch{me && ` (${me.branch.name})`}</SelectItem>
        <SelectItem value="all">All branches</SelectItem>
        {others.map((branch) => (
          <SelectItem key={branch.id} value={String(branch.id)}>
            {branch.name}
          </SelectItem>
        ))}
        {/* A shared link to a branch this list doesn't offer (or not yet loaded) still shows what it filters by. */}
        {!["mine", "all"].includes(filter.value) && !others.some((branch) => String(branch.id) === filter.value) && (
          <SelectItem value={filter.value}>
            {branches?.find((branch) => String(branch.id) === filter.value)?.name ?? "Another branch"}
          </SelectItem>
        )}
      </SelectContent>
    </Select>
  )
}
