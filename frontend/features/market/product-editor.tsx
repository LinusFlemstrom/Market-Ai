"use client";

import { useState } from "react";
import type { ProductDetails, ProductIdentification } from "@contracts/product";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { percent } from "@/lib/format";

const FIELDS = [
  { name: "brand", label: "Brand" },
  { name: "model", label: "Model" },
  { name: "color", label: "Colour" },
  { name: "category", label: "Type of item" },
] as const;

interface ProductEditorProps {
  identification: ProductIdentification;
  busy: boolean;
  onSubmit: (product: ProductDetails) => void;
  onCancel?: () => void;
}

export function ProductEditor({ identification, busy, onSubmit, onCancel }: ProductEditorProps) {
  const { product, identification_candidates: candidates } = identification;
  const [draft, setDraft] = useState(product);
  const searchable = Boolean(draft.brand?.trim() || draft.model?.trim() || draft.category?.trim());

  function submit() {
    const clean = (value: string | null) => value?.trim() || null;
    const next: ProductDetails = {
      ...draft,
      brand: clean(draft.brand),
      model: clean(draft.model),
      color: clean(draft.color),
      category: clean(draft.category),
    };
    const renamed = next.brand !== product.brand || next.model !== product.model;
    onSubmit(renamed ? { ...next, name: [next.brand, next.model].filter(Boolean).join(" ") || null } : next);
  }

  return (
    <form
      className="grid gap-5 rounded-md bg-surface p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {candidates.length > 0 && (
        <fieldset>
          <legend className="mb-2 font-medium">It could also be one of these</legend>
          <div className="flex flex-wrap gap-2">
            {candidates.map((candidate) => (
              <Button
                key={candidate.name}
                variant="secondary"
                className="h-auto py-2 whitespace-normal"
                onClick={() => {
                  const { brand, name } = candidate;
                  const model =
                    brand && name.toLowerCase().startsWith(`${brand.toLowerCase()} `)
                      ? name.slice(brand.length + 1)
                      : name;
                  setDraft({ ...draft, brand, model });
                }}
              >
                {candidate.name}
                <span className="font-normal text-muted">{percent(candidate.confidence * 100)}</span>
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(({ name, label }) => (
          <Field
            key={name}
            label={label}
            maxLength={100}
            value={draft[name] ?? ""}
            onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || !searchable}>
          {busy ? "Checking prices" : "Check prices for this item"}
        </Button>
        {onCancel && (
          <Button variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
