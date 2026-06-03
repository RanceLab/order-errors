import {
  getLegacyTempOrderIssues,
  searchLegacyTempOrders,
  updateLegacyTempOrderIgnoredState,
} from "@/lib/orders";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const searchTerm = searchParams.get("search")?.trim();

  if (searchTerm !== undefined) {
    if (!searchTerm) {
      return Response.json(
        { error: "search must not be empty." },
        { status: 400 },
      );
    }

    const orders = await searchLegacyTempOrders(searchTerm);

    return Response.json(orders);
  }

  const daysParam = searchParams.get("days") ?? "10";
  const daysToFetch = Number(daysParam);
  const isIgnoredOnOrderErrors = searchParams.get("ignored") === "true";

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

  const orders = await getLegacyTempOrderIssues(
    daysToFetch,
    isIgnoredOnOrderErrors,
  );

  return Response.json(orders);
}

export async function PATCH(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (
    body === null ||
    typeof body !== "object" ||
    !("id" in body) ||
    typeof body.id !== "string" ||
    body.id.trim() === "" ||
    !("isIgnoredOnOrderErrors" in body) ||
    typeof body.isIgnoredOnOrderErrors !== "boolean"
  ) {
    return Response.json(
      { error: "id and isIgnoredOnOrderErrors are required." },
      { status: 400 },
    );
  }

  const didUpdateOrder = await updateLegacyTempOrderIgnoredState(
    body.id,
    body.isIgnoredOnOrderErrors,
  );

  if (!didUpdateOrder) {
    return Response.json({ error: "Order not found." }, { status: 404 });
  }

  return Response.json({ success: true });
}
