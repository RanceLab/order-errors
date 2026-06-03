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
  isIgnoredOnOrderErrors: boolean | null;
};

type UpdateLegacyTempOrderIgnoredStateRow = {
  id: string;
};

export async function getLegacyTempOrderIssues(
  daysToFetch: number,
  isIgnoredOnOrderErrors = false,
) {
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
        "orderNumber",
        "isIgnoredOnOrderErrors"
      from public."LegacyTempOrder"
      where "updatedAt" >=
        (now() at time zone 'UTC') - (${daysToFetch} * interval '1 day')
        and coalesce("isIgnoredOnOrderErrors", false) = ${isIgnoredOnOrderErrors}
        and not (
          coalesce("orderJson" #>> '{orderData,payment,id}', '') =
            'add-payement-ref'
          or exists (
            select 1
            from jsonb_array_elements(
              case
                when jsonb_typeof("orderJson" #> '{orderData,payment}') =
                  'array'
                then "orderJson" #> '{orderData,payment}'
                else '[]'
              end
            ) as payment
            where payment ->> 'id' = 'add-payement-ref'
          )
        )
        and (
          ${isIgnoredOnOrderErrors}
          or (
            nullif(trim(error), '') is not null
            or (
              "orderStatus" = 'PENDING'
              and "updatedAt" <= (now() at time zone 'UTC') - interval '5 minutes'
            )
          )
        )
      order by "updatedAt" desc
    `;

    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      isIgnoredOnOrderErrors: row.isIgnoredOnOrderErrors ?? false,
    }));
  } finally {
    await sql.end();
  }
}

export async function searchLegacyTempOrders(searchTerm: string) {
  const ordersDatabaseUrl = process.env.ORDERS_DATABASE_URL;

  if (!ordersDatabaseUrl) {
    throw new Error("ORDERS_DATABASE_URL is not configured.");
  }

  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return [];
  }

  const sql = postgres(ordersDatabaseUrl, { max: 1 });
  const searchPattern = `%${normalizedSearchTerm}%`;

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
        "orderNumber",
        "isIgnoredOnOrderErrors"
      from public."LegacyTempOrder"
      where
        "updatedAt" >= (now() at time zone 'UTC') - (100 * interval '1 day')
        and (
          "transactionId" ilike ${searchPattern}
          or "orderJson"::text ilike ${searchPattern}
          or coalesce("paymentDetails"::text, '') ilike ${searchPattern}
        )
      order by "updatedAt" desc
    `;

    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      isIgnoredOnOrderErrors: row.isIgnoredOnOrderErrors ?? false,
    }));
  } finally {
    await sql.end();
  }
}

export async function updateLegacyTempOrderIgnoredState(
  id: string,
  isIgnoredOnOrderErrors: boolean,
) {
  const ordersDatabaseUrl = process.env.ORDERS_DATABASE_URL;

  if (!ordersDatabaseUrl) {
    throw new Error("ORDERS_DATABASE_URL is not configured.");
  }

  const sql = postgres(ordersDatabaseUrl, { max: 1 });

  try {
    const rows = await sql<UpdateLegacyTempOrderIgnoredStateRow[]>`
      update public."LegacyTempOrder"
      set "isIgnoredOnOrderErrors" = ${isIgnoredOnOrderErrors}
      where id = ${id}
      returning id
    `;

    return rows.length > 0;
  } finally {
    await sql.end();
  }
}

export type LegacyTempOrderIssuesResponse = Awaited<
  ReturnType<typeof getLegacyTempOrderIssues>
>;

export type LegacyTempOrderIssue = LegacyTempOrderIssuesResponse[number];
