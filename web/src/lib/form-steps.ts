/*
 * Forms that are filled in one part at a time (COURTAL-130): Find a match and Organise. A part is greyed
 * out until the part before it is complete, and pressing the sheet's button with something missing marks
 * the incomplete parts instead of sending.
 */

/** What each incomplete part still needs. A part that is not in it is complete. */
export type Missing<P extends string, M = string> = Partial<Record<P, M>>;

/** The parts to grey out: every part after the first incomplete one. */
export function lockedAfter<P extends string>(order: readonly P[], missing: Missing<P, unknown>): P[] {
  const first = order.findIndex((part) => missing[part] !== undefined);
  return first === -1 ? [] : order.slice(first + 1);
}

/** The first part with something to show, in the form's order. */
export function firstOf<P extends string>(order: readonly P[], errors: Missing<P, unknown>): P | null {
  return order.find((part) => errors[part] !== undefined) ?? null;
}

type FieldError = { field?: unknown; message?: unknown };

/**
 * The fields a 400 from the API names (problem+json `errors`, api/CONVENTIONS.md), as the parts of the form
 * they belong to, each with the API's message. `partOf` gives a field's part, or null for a field the form
 * has no part for. The first message for a part wins.
 */
export function fieldErrors<P extends string>(
  problem: unknown,
  partOf: (field: string) => P | null,
): Missing<P> {
  const errors = (problem as { errors?: unknown } | null | undefined)?.errors;
  const found: Missing<P> = {};
  if (!Array.isArray(errors)) return found;
  for (const error of errors as FieldError[]) {
    if (typeof error?.field !== "string" || typeof error.message !== "string" || !error.message) continue;
    const part = partOf(error.field);
    if (part && found[part] === undefined) found[part] = error.message;
  }
  return found;
}

/** A field's name without what follows it: "hours[0].day" and "hours.0" are both "hours". */
export function fieldRoot(field: string): string {
  return field.split(/[.[]/, 1)[0];
}
