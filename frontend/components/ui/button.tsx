import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonStyles = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-semibold whitespace-nowrap transition enabled:active:scale-[.98] disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white shadow-[0_4px_12px_#2155ef25] hover:bg-brand-dark hover:shadow-[0_6px_18px_#2155ef35]",
        secondary: "border border-line bg-surface shadow-xs enabled:hover:border-brand enabled:hover:text-brand aria-pressed:border-brand aria-pressed:bg-tint aria-pressed:text-brand",
        quiet: "px-2 text-muted underline-offset-4 hover:text-ink hover:underline",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles>;

export function Button({ variant, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles({ variant }), className)} {...props} />;
}
