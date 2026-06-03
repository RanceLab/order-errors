import Link from "next/link";

import { AllLegacyTempOrdersLookupTable } from "@/components/recent-legacy-temp-orders-table";
import { buttonVariants } from "@/components/ui/button";

export const metadata = {
  title: "All orders lookup",
};

export default function AllOrdersPage() {
  return (
    <main className="flex flex-1 bg-blue-300 px-4 py-8 text-foreground">
      <section className="flex w-full flex-col gap-6">
        <div>
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/"
          >
            Back to order issues
          </Link>
        </div>
        <AllLegacyTempOrdersLookupTable />
      </section>
    </main>
  );
}
