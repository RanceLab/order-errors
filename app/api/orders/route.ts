import { getLegacyTempOrderIssues } from "@/lib/orders";

export async function GET(request: Request) {
  const daysParam = new URL(request.url).searchParams.get("days") ?? "10";
  const daysToFetch = Number(daysParam);

  if (
    !Number.isInteger(daysToFetch) ||
    daysToFetch < 1 ||
    daysToFetch > 100
  ) {
    return Response.json(
      { error: "days must be an integer between 1 and 100." },
      { status: 400 },
    );
  }

  const orders = await getLegacyTempOrderIssues(daysToFetch);

  return Response.json(orders);
}
