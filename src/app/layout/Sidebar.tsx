import { ChevronDownIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react"
import { Fragment, useState } from "react"
import { NavLink, useLocation } from "react-router-dom"

import { company } from "@/app/company"
import { useCan } from "@/app/auth"
import { appPages, canOpen, type AppPage } from "@/app/layout/navigation"
import { cn } from "@/lib/utils"

// Below `md` the sidebar is always icons-only, so it never covers the page on phones.
// From `md` up, `collapsed` switches between icons-only and full width.
export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const can = useCan()
  const showLabels = collapsed ? "sr-only" : "sr-only md:not-sr-only"

  return (
    <aside
      data-ui="sidebar"
      className={cn(
        "fixed inset-y-0 left-0 z-20 flex w-14 flex-col text-sidebar-foreground transition-[width]",
        !collapsed && "md:w-56",
      )}
    >
      <div className="flex h-14 items-center justify-center overflow-hidden  px-2">
        {/* Icons-only shows just the left (panel) part of the logo. Dark mode has its own logo, readable on dark. */}
        <img
          src="/logo.webp"
          alt={company.name}
          className={cn("h-9 w-9 object-cover object-left dark:hidden", !collapsed && "md:h-10 md:w-auto md:object-contain")}
        />
        <img
          src="/logo-dark.png"
          alt={company.name}
          className={cn("hidden h-9 w-9 object-cover object-left dark:block", !collapsed && "md:h-10 md:w-auto md:object-contain")}
        />
      </div>
      {/* Only the links scroll when they don't fit; the logo and the collapse button stay in place. */}
      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        {appPages
          .filter((page) => canOpen(can, page.permission))
          .map(({ to, label, icon: Icon, end, section, children }, i, pages) => (
            <Fragment key={to}>
              {/* Heading where a new section starts; icons-only shows just a divider. */}
              {section && section !== pages[i - 1]?.section && (
                <div className={cn(!collapsed && "md:border-t-0")}>
                  <span className={cn(showLabels, "px-3 text-xs font-medium text-muted-foreground")}>{section}</span>
                </div>
              )}
              {children ? (
                <SidebarGroup label={label} to={to} icon={Icon} links={children.filter((child) => canOpen(can, child.permission))} collapsed={collapsed} />
              ) : (
                <SidebarLink to={to} end={end} label={label} icon={Icon} collapsed={collapsed} />
              )}
            </Fragment>
          ))}
      </nav>
      <div className="hidden border-t p-2 md:block">
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
            !collapsed && "justify-start",
          )}
        >
          {collapsed ? <PanelLeftOpenIcon className="size-4 shrink-0" /> : <PanelLeftCloseIcon className="size-4 shrink-0" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  )
}

function linkClass(collapsed: boolean, isActive: boolean) {
  return cn(
    "flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
    !collapsed && "md:justify-start",
    isActive
      ? "relative bg-card/85 font-semibold text-foreground shadow-card before:absolute before:top-1/2 before:left-1 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-full before:bg-primary dark:bg-foreground/8"
      : "text-muted-foreground hover:bg-card/50 hover:text-foreground dark:hover:bg-foreground/5",
  )
}

function SidebarLink({ to, end, label, icon: Icon, collapsed }: Pick<AppPage, "to" | "end" | "label" | "icon"> & { collapsed: boolean }) {
  return (
    <NavLink to={to} end={end} title={label} className={({ isActive }) => linkClass(collapsed, isActive)}>
      <Icon className="size-4 shrink-0" />
      <span className={collapsed ? "sr-only" : "sr-only md:not-sr-only"}>{label}</span>
    </NavLink>
  )
}

// A heading link that folds its links away; it starts open while one of them is the current page.
function SidebarGroup({ label, to, icon: Icon, links, collapsed }: Pick<AppPage, "to" | "label" | "icon"> & { links: AppPage[]; collapsed: boolean }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(() => pathname.startsWith(to))
  const showLabels = collapsed ? "sr-only" : "sr-only md:not-sr-only"

  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} title={label} className={linkClass(collapsed, false)}>
        <Icon className="size-4 shrink-0" />
        <span className={cn(showLabels, "flex-1 text-left")}>{label}</span>
        <ChevronDownIcon className={cn("hidden size-4 shrink-0 transition-transform", !collapsed && "md:block", open && "rotate-180")} />
      </button>
      {open && (
        <div className={cn("flex flex-col gap-1", !collapsed && "md:ml-4 md:border-l md:pl-2")}>
          {links.map((link) => (
            <SidebarLink key={link.to} to={link.to} end={link.end} label={link.label} icon={link.icon} collapsed={collapsed} />
          ))}
        </div>
      )}
    </>
  )
}
