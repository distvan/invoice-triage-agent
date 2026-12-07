const ALLOWED_CATEGORIES: readonly string[] = Object.freeze([
  "Cloud_Infrastructure",
  "SaaS_Subscriptions",
  "Office_and_Hardware",
  "Utilities_and_Telecom",
  "Needs_Manual_Review",
]);

const FALLBACK = "Needs_Manual_Review";

/** The closed list of business categories an invoice may be filed under, with a manual-review fallback. */
export class CategoryPolicy {
  /** Returns the allowed categories, in fixed order, as a frozen array. */
  allowed(): readonly string[] {
    return ALLOWED_CATEGORIES;
  }

  /** Whether the category exactly (case-sensitive, untrimmed) matches an allowed one. */
  isAllowed(category: string): boolean {
    return ALLOWED_CATEGORIES.includes(category);
  }

  /** Returns the category when allowed, otherwise the fallback. */
  resolve(category: string): string {
    return this.isAllowed(category) ? category : FALLBACK;
  }

  /** Returns the fallback category, "Needs_Manual_Review". */
  fallback(): string {
    return FALLBACK;
  }
}
