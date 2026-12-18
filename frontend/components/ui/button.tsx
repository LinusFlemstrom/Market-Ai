import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonStyles = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-medium whitespace-nowrap transition-colors disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-ink text-white enabled:hover:bg-[#2b333c] [a]:hover:bg-[#2b333c]",
        secondary: "border border-line bg-surface hover:border-ink",
        onDark: "border border-white/40 text-white hover:border-white",
        light: "bg-white text-ink hover:bg-paper",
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
