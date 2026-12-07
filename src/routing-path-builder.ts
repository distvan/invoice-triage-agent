import type { CategoryPolicy } from "./category-policy.ts";
import type { ReviewRoute } from "./review-policy.ts";

export type RoutingInput = {
  route: ReviewRoute;
  originalFileName: string;
  category?: string;
  date?: string;
  vendor?: string;
  invoiceNumber?: string;
};

const MISSING = "auto route needs category, date, vendor and invoiceNumber";
const BAD_DATE = "auto route needs a YYYY-MM-DD date";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SEGMENT_MAX = 40;
const STEM_MAX = 80;

/** Builds a safe, relative target path for a routed invoice from its route and extracted values. */
export class RoutingPathBuilder {
  readonly #categories: CategoryPolicy;

  /** Creates a builder that checks auto-route categories against the given policy. */
  constructor(categories: CategoryPolicy) {
    this.#categories = categories;
  }

  /** Makes one path segment safe: ASCII letters, digits and single inner dashes, at most maxLength, or "UNKNOWN". */
  static sanitizeSegment(value: string, maxLength: number): string {
    const result = value
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxLength)
      .replace(/-+$/, "");
    return result === "" ? "UNKNOWN" : result;
  }

  /** Returns the relative target path (with "/" separators) for the input's route; throws on unusable auto/pending values. */
  build(input: RoutingInput): string {
    const { route, originalFileName, category, date, vendor, invoiceNumber } = input;

    if (route === "manual_review") {
      const dot = originalFileName.lastIndexOf(".");
      const stem = dot === -1 ? originalFileName : originalFileName.slice(0, dot);
      return `needs_manual_review/${RoutingPathBuilder.sanitizeSegment(stem, STEM_MAX)}.pdf`;
    }

    if (route === "pending_approval") {
      if (date === undefined || vendor === undefined || invoiceNumber === undefined) {
        throw new Error(MISSING);
      }
      if (!DATE_PATTERN.test(date)) {
        throw new Error(BAD_DATE);
      }
      return `pending_approval/${this.#fileName(date, vendor, invoiceNumber)}`;
    }

    if (category === undefined || date === undefined || vendor === undefined || invoiceNumber === undefined) {
      throw new Error(MISSING);
    }
    if (!this.#categories.isAllowed(category) || category === this.#categories.fallback()) {
      throw new Error(`auto route needs an allowed category other than Needs_Manual_Review: ${category}`);
    }
    if (!DATE_PATTERN.test(date)) {
      throw new Error(BAD_DATE);
    }
    return `sorted/${date.slice(0, 4)}/${category}/${this.#fileName(date, vendor, invoiceNumber)}`;
  }

  #fileName(date: string, vendor: string, invoiceNumber: string): string {
    const safeVendor = RoutingPathBuilder.sanitizeSegment(vendor, SEGMENT_MAX);
    const safeNumber = RoutingPathBuilder.sanitizeSegment(invoiceNumber, SEGMENT_MAX);
    return `${date}_${safeVendor}_${safeNumber}.pdf`;
  }
}
