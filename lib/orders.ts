import postgres from "postgres";

type LegacyTempOrderIssueQueryRow = {
  id: string;
  transactionId: string;
  orderJson: unknown;
  paymentStatus: string;
  orderStatus: string;
  paymentDetails: unknown | null;
  eBillId: string;
  eBillHtml: string | null;
  createdAt: Date;
  updatedAt: Date;
  restaurantName: string;
  error: string | null;
  orderNumber: string | null;
};

export async function getLegacyTempOrderIssues(daysToFetch: number) {
  const ordersDatabaseUrl = process.env.ORDERS_DATABASE_URL;

  if (!ordersDatabaseUrl) {
    throw new Error("ORDERS_DATABASE_URL is not configured.");
  }

  const sql = postgres(ordersDatabaseUrl, { max: 1 });

  try {
    const rows = await sql<LegacyTempOrderIssueQueryRow[]>`
      select
        id,
        "transactionId",
        "orderJson",
        "paymentStatus",
        "orderStatus",
        "paymentDetails",
        "eBillId",
        "eBillHtml",
        "createdAt" at time zone 'UTC' as "createdAt",
        "updatedAt" at time zone 'UTC' as "updatedAt",
        "restaurantName",
        error,
        "orderNumber"
      from public."LegacyTempOrder"
      where "updatedAt" >=
        (now() at time zone 'UTC') - (${daysToFetch} * interval '1 day')
        and (
          nullif(trim(error), '') is not null
          or (
            "orderStatus" = 'PENDING'
            and "updatedAt" <= (now() at time zone 'UTC') - interval '5 minutes'
          )
        )
      order by "updatedAt" desc
    `;

    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  } finally {
    await sql.end();
  }
}

export type LegacyTempOrderIssuesResponse = Awaited<
  ReturnType<typeof getLegacyTempOrderIssues>
>;

export type LegacyTempOrderIssue = LegacyTempOrderIssuesResponse[number];
