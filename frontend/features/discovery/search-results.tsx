import { ChevronRight } from "lucide-react";
import type { ProviderStatus } from "@contracts/api";
import type { ComparableListing } from "@contracts/market";
import type { ProductIdentification } from "@contracts/product";
import { useTestData } from "@/components/test-data";
import { ItemPhoto, SearchPhoto } from "@/components/ui/item-photo";
import { Notice } from "@/components/ui/notice";
import { MATCH } from "@/features/listings/listing-details";
import { ListingLink } from "@/features/listings/listing-navigation";
import { money, percent, productTitle, sourceName } from "@/lib/format";
import { candidateName } from "./search-params";

export function ListingCard({ listing }: { listing: ComparableListing }) {
  const facts = [
    `Size: ${listing.size ?? "Not stated"}`,
    `Condition: ${listing.condition ?? "Not stated"}`,
    sourceName(listing.source),
    MATCH[listing.product_match],
  ];
  return (
    <li className="rounded-md bg-surface transition-colors hover:border-brand/50">
      <ListingLink
        listing={listing}
        aria-label={`View ${listing.title}, ${money(listing.price, listing.currency)}, ${sourceName(listing.source)}`}
        className="group flex h-full items-center gap-3 rounded-[inherit] p-3 sm:gap-4 sm:p-4"
      >
        <ItemPhoto src={listing.image_url} alt="" className="size-20 sm:size-28" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold wrap-anywhere group-hover:text-brand">{listing.title}</h3>
          <p className="tabular mt-1">
            <span className="text-lg font-semibold text-asking">{money(listing.price, listing.currency)}</span>
            {listing.original_currency !== listing.currency && (
              <span className="text-sm text-muted"> ({money(listing.original_price, listing.original_currency)})</span>
            )}
            {listing.shipping_cost !== null && (
              <span className="text-sm text-muted"> + {money(listing.shipping_cost, listing.currency)} shipping</span>
            )}
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
            {facts.map((fact) => (
              <li key={fact} className="first-letter:uppercase">
                {fact}
              </li>
            ))}
          </ul>
        </div>
        <ChevronRight className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand" size={18} aria-hidden />
      </ListingLink>
    </li>
  );
}

const STATUS = {
  identified: "Identified",
  ambiguous: "Not certain",
  unidentified: "Not identified",
};

interface PhotoResultProps {
  identification: ProductIdentification;
  photo: File | null;
  /** True when the search also had words, so results can come from them alone. */
  hasWords: boolean;
}

export function PhotoResult({ identification, hasWords, photo }: PhotoResultProps) {
  const synthetic = useTestData();
  const { identification_status: status, confidence, identification_candidates: candidates } = identification;
  const sure = confidence !== null ? ` The image model is ${percent(confidence * 100)} sure.` : "";
  return (
    <section aria-labelledby="photo-result" className="flex flex-col gap-5 rounded-md bg-surface p-5 sm:flex-row sm:items-center">
      {photo && <SearchPhoto file={photo} className="h-36 w-full sm:w-44" zoom />}
      <div className="min-w-0">
        <h2 id="photo-result" className="mb-2">
          {synthetic ? "Sample result for your photo" : "What the photo shows"}
        </h2>
        {synthetic && <p className="mb-2 text-sm text-muted">Test mode uses sample matches and prices. It can’t recognize your item.</p>}
        {status === "unidentified" ? (
          <p>
            TAGR could not tell what the item in the photo is.{" "}
            {hasWords
              ? "The results come from your words only."
              : "Add words to the search, or try a clearer photo of the whole item."}
          </p>
        ) : (
          <>
            <p>
              <span className="font-semibold">{productTitle(identification.product)}</span>
              {!synthetic && `. ${STATUS[status]}.${sure}`}
            </p>
            {status === "ambiguous" && (
              <p className="mt-2">
                TAGR is not sure about this, so the results may be for a different item. Add words to the search to
                narrow it down.
              </p>
            )}
          </>
        )}
        {status !== "identified" && candidates.length > 0 && (
          <div className="mt-3">
            <p className="text-sm text-muted">It could also be:</p>
            <ul className="mt-1 list-disc pl-5">
              {candidates.map((candidate) => (
                <li key={`${candidate.brand}-${candidate.name}`}>
                  {candidateName(candidate)} ({percent(candidate.confidence * 100)})
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function providerText(provider: ProviderStatus): string {
  return provider.state === "not_configured" ? "not connected" : (provider.detail ?? "did not answer");
}

/** Marketplaces that are not connected or did not answer. Nothing when every marketplace answered. */
export function ProviderNotice({ providers }: { providers: ProviderStatus[] }) {
  const missing = providers.filter((provider) => provider.state !== "ok");
  if (missing.length === 0) return null;
  const none = missing.length === providers.length;
  return (
    <Notice tone="caution" title={none ? "No marketplace could be asked" : "Some marketplaces are missing"}>
      <ul>
        {missing.map((provider) => (
          <li key={provider.name}>
            {sourceName(provider.name)}: {providerText(provider)}
          </li>
        ))}
      </ul>
    </Notice>
  );
}
