import type { GridState } from "ag-grid-community";

export const gridStateCookieName = "legacyTempOrdersGridState";
export const daysToFetchCookieName = "legacyTempOrdersDaysToFetch";
export const ignoredOrdersGridStateCookieName =
  "ignoredLegacyTempOrdersGridState";
export const ignoredOrdersDaysToFetchCookieName =
  "ignoredLegacyTempOrdersDaysToFetch";
export const defaultDaysToFetch = 1;
export const stateCookieMaxAge = 60 * 60 * 24 * 365;

export function parseDaysToFetch(value: string | undefined) {
  if (!value) {
    return defaultDaysToFetch;
  }

  const daysToFetch = Number(decodeURIComponent(value));

  if (
    Number.isInteger(daysToFetch) &&
    daysToFetch >= 1 &&
    daysToFetch <= 100
  ) {
    return daysToFetch;
  }

  return defaultDaysToFetch;
}

export function parseGridState(value: string | undefined): GridState | undefined {
  if (!value) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(value));

    if (parsed !== null && typeof parsed === "object") {
      return parsed;
    }
  } catch {
    return undefined;
  }

  return undefined;
}
