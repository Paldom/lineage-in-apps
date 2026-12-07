"use client"

import type { ComponentProps } from "react"
import { Dialog as Base } from "@base-ui/react/dialog"

export const Dialog = Base.Root
export const DialogTrigger = Base.Trigger

export function DialogHeader(props: ComponentProps<"div">) {
  return <div className="flex flex-col gap-1" {...props} />
}

export function DialogTitle(props: Base.Title.Props) {
  return <Base.Title className="text-base font-medium" {...props} />
}

export function DialogDescription(props: Base.Description.Props) {
  return <Base.Description className="text-sm text-muted-foreground" {...props} />
}

export function DialogContent({ className, children, ...props }: Base.Popup.Props) {
  return (
    <Base.Portal>
      <Base.Backdrop className="fixed inset-0 z-40 bg-black/20" />
      <Base.Popup
        className={`fixed left-1/2 top-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg outline-none ${className ?? ""}`}
        {...props}
      >
        {children}
      </Base.Popup>
    </Base.Portal>
  )
}
