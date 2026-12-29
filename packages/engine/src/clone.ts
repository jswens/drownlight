/** Built into browsers and Node, but not part of the plain ES library this package is checked against. */
declare function structuredClone<T>(value: T): T;

export const clone = <T>(value: T): T => structuredClone(value);
