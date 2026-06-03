import Link from "next/link";
import { cookies } from "next/headers";

import { IgnoredLegacyTempOrdersTable } from "@/components/recent-legacy-temp-orders-table";
import { buttonVariants } from "@/components/ui/button";
import {
  ignoredOrdersDaysToFetchCookieName,
  ignoredOrdersGridStateCookieName,
  parseDaysToFetch,
  parseGridState,
} from "@/lib/order-table-state";

export const metadata = {
  title: "Ignored Orders",
};

export default async function IgnoredOrdersPage() {
  const cookieStore = await cookies();
  const initialDaysToFetch = parseDaysToFetch(
    cookieStore.get(ignoredOrdersDaysToFetchCookieName)?.value,
  );
  const initialGridState = parseGridState(
    cookieStore.get(ignoredOrdersGridStateCookieName)?.value,
  );

  return (
    <main className="flex flex-1 bg-red-300 px-4 py-8 text-foreground">
      <section className="flex w-full flex-col gap-6">
        <div>
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/"
          >
            Back to orders
          </Link>
        </div>
        <IgnoredLegacyTempOrdersTable
          initialDaysToFetch={initialDaysToFetch}
          initialGridState={initialGridState}
        />
      </section>
    </main>
  );
}
