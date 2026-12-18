import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface NoticeProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  tone?: "neutral" | "error" | "caution";
}

export function Notice({ title, children, action, tone = "neutral" }: NoticeProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-md border border-line bg-surface p-4",
        tone === "error" && "border-danger",
        tone === "caution" && "border-transparent bg-caution",
      )}
    >
      <div className="min-w-0 max-w-prose">
        <p className={cn("font-semibold", tone === "error" && "text-danger")}>{title}</p>
        {children && <div className="text-muted">{children}</div>}
      </div>
      {action}
    </div>
  );
}
