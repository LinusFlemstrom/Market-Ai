import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const inputStyles =
  "min-h-12 w-full min-w-0 rounded-md border border-line bg-surface px-3.5 placeholder:text-muted transition hover:border-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10";

type FieldProps = ComponentProps<"input"> & { label: string; suffix?: string; error?: string | null };

export function Field({ label, suffix, error, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={cn(inputStyles, suffix && "pr-12", error && "border-danger")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
            {suffix}
          </span>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
