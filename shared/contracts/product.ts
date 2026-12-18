export type IdentificationStatus = "identified" | "ambiguous" | "unidentified";

export interface ProductAttributes {
  size: string | null;
  material: string | null;
  condition: "new" | "like_new" | "good" | "fair" | "poor" | "unknown";
}

export interface ProductDetails {
  name: string | null;
  brand: string | null;
  category: string | null;
  model: string | null;
  color: string | null;
  gender: string | null;
}

export interface IdentificationCandidate {
  name: string;
  brand: string | null;
  confidence: number;
}

export interface ProductIdentification {
  product_id: string;
  identification_status: IdentificationStatus;
  product: ProductDetails;
  /** The vision model's own estimate, 0-1. Null when nothing was identified by a model. */
  confidence: number | null;
  attributes: ProductAttributes;
  identification_candidates: IdentificationCandidate[];
  search_terms: string[];
  /** What is visible in the photos that supports the answer, such as a logo or the text on a label. */
  evidence: string[];
}
