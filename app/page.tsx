import { cookies } from "next/headers";

import { RecentLegacyTempOrdersTable } from "@/components/recent-legacy-temp-orders-table";
import {
  daysToFetchCookieName,
  gridStateCookieName,
  ignoredOrdersDaysToFetchCookieName,
  ignoredOrdersGridStateCookieName,
  parseDaysToFetch,
  parseGridState,
} from "@/lib/order-table-state";

export default async function Home() {
  const cookieStore = await cookies();
  const initialDaysToFetch = parseDaysToFetch(
    cookieStore.get(daysToFetchCookieName)?.value,
  );
  const initialGridState = parseGridState(
    cookieStore.get(gridStateCookieName)?.value,
  );
  const initialIgnoredOrdersDaysToFetch = parseDaysToFetch(
    cookieStore.get(ignoredOrdersDaysToFetchCookieName)?.value,
  );
  const initialIgnoredOrdersGridState = parseGridState(
    cookieStore.get(ignoredOrdersGridStateCookieName)?.value,
  );

  return (
    <main className="flex flex-1 bg-background px-4 py-8 text-foreground">
      <section className="flex w-full flex-col gap-6">
        <RecentLegacyTempOrdersTable
          initialDaysToFetch={initialDaysToFetch}
          initialGridState={initialGridState}
          initialIgnoredOrdersDaysToFetch={initialIgnoredOrdersDaysToFetch}
          initialIgnoredOrdersGridState={initialIgnoredOrdersGridState}
        />
      </section>
    </main>
  );
}
