"use client"

import { Popover as Base } from "@base-ui/react/popover"

export const Popover = Base.Root
export const PopoverTrigger = Base.Trigger

export function PopoverContent({
  className,
  align = "center",
  ...props
}: Base.Popup.Props & Pick<Base.Positioner.Props, "align">) {
  return (
    <Base.Portal>
      <Base.Positioner sideOffset={6} align={align} className="z-50">
        <Base.Popup
          data-slot="popover-content"
          className={`flex flex-col rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-md outline-none ${className ?? ""}`}
          {...props}
        />
      </Base.Positioner>
    </Base.Portal>
  )
}
