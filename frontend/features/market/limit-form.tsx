import { useId, useState } from "react";
import type { MarketAnalysis } from "@contracts/market";
import { Button } from "@/components/ui/button";
import { Field, inputStyles } from "@/components/ui/field";

export type Limits = Pick<MarketAnalysis, "size" | "condition">;
export const ALL_ITEMS: Limits = { size: null, condition: null };

interface LimitFormProps {
  limits: Limits;
  /** Read from the photos. Offered as a choice, so nobody takes the prices for all sizes as prices for this one. */
  suggestedSize: string | null;
  busy: boolean;
  onApply: (limits: Limits) => void;
}

/** Limits the prices to the user's own size and condition. */
export function LimitForm({ limits, suggestedSize, busy, onApply }: LimitFormProps) {
  const id = useId();
  const [size, setSize] = useState(limits.size ?? "");
  const [condition, setCondition] = useState<Limits["condition"]>(limits.condition);
  return (
    <form
      aria-label="Limit the prices to your item"
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onApply({ size: size.trim() || null, condition });
      }}
    >
      <Field
        label="Size"
        className="w-28"
        maxLength={20}
        placeholder="All"
        value={size}
        onChange={(event) => setSize(event.target.value)}
      />
      <div className="w-36">
        <label htmlFor={id} className="mb-1 block text-sm font-medium">
          Condition
        </label>
        <select
          id={id}
          value={condition ?? ""}
          onChange={({ target }) =>
            setCondition(target.value === "new" || target.value === "used" ? target.value : null)
          }
          className={inputStyles}
        >
          <option value="">All</option>
          <option value="new">New</option>
          <option value="used">Used</option>
        </select>
      </div>
      <Button type="submit" variant="secondary" disabled={busy}>
        Show prices for this
      </Button>
      {suggestedSize && limits.size === null && (
        <Button variant="quiet" disabled={busy} onClick={() => onApply({ size: suggestedSize, condition })}>
          Only size {suggestedSize}, as on the photo
        </Button>
      )}
      {(limits.size !== null || limits.condition !== null) && (
        <Button variant="quiet" disabled={busy} onClick={() => onApply(ALL_ITEMS)}>
          Show all sizes and conditions
        </Button>
      )}
    </form>
  );
}
