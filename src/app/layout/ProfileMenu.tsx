import { ImagesIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon, UserIcon } from "lucide-react"

import { useLogout, useMe } from "@/app/auth"
import { useAppearance, type Mode } from "@/app/theme"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const modes = [
  { id: "light", label: "Light", icon: SunIcon },
  { id: "dark", label: "Dark", icon: MoonIcon },
  { id: "system", label: "System", icon: MonitorIcon },
] as const

// Picker cells: the check mark is replaced by a highlighted cell, and choosing keeps the menu open to compare.
const cell =
  "justify-center rounded-md border border-transparent py-1.5 pr-1.5 data-[state=checked]:border-ring data-[state=checked]:bg-accent data-[state=checked]:text-accent-foreground [&>[data-slot=dropdown-menu-radio-item-indicator]]:hidden"

export function ProfileMenu() {
  const { data: me } = useMe()
  const logout = useLogout()
  const appearance = useAppearance()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="ml-auto rounded-full" aria-label="Open profile menu">
          <Avatar>
            <AvatarFallback>
              <UserIcon className="size-4" />
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {me && (
          <>
            <DropdownMenuLabel className="font-normal">
              <div className="truncate font-medium text-foreground">{me.name}</div>
              <div className="truncate">{me.email}</div>
              <div className="truncate">{me.roleName}</div>
              <div className="truncate">
                {me.branch.code} {me.branch.name}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuLabel>Mode</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={appearance.mode}
          onValueChange={(value) => appearance.setMode(value as Mode)}
          className="grid grid-cols-3 gap-1 px-1"
        >
          {modes.map(({ id, label, icon: Icon }) => (
            <DropdownMenuRadioItem
              key={id}
              value={id}
              onSelect={(event) => event.preventDefault()}
              className={cn(cell, "flex-col gap-1 text-xs")}
            >
              <Icon />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Background</DropdownMenuLabel>
        {/* Stays open, so the user can click through the scenes and watch the sidebar change. */}
        <DropdownMenuItem onSelect={(event) => {
          event.preventDefault()
          appearance.nextScene()
        }}>
          <ImagesIcon />
          <span className="flex-1">{appearance.scene.name}</span>
          <span className="text-xs text-muted-foreground">Next</span>
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          checked={appearance.autoScene}
          onCheckedChange={appearance.setAutoScene}
          onSelect={(event) => event.preventDefault()}
        >
          Change every 15 seconds
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={logout.isPending} onSelect={() => logout.mutate()}>
          <LogOutIcon />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
