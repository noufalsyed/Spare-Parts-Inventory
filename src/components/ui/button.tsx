import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
export function Button({
  asChild = false,
  className = "",
  ...props
}: ComponentProps<"button"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={
        "inline-flex items-center justify-center rounded-md font-medium focus-visible:ring-2 disabled:pointer-events-none " +
        className
      }
      {...props}
    />
  );
}
