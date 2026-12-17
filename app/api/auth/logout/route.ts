import { isSameOriginRequest } from "@/lib/auth";
import { destroyAdminSession } from "@/lib/session";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  await destroyAdminSession();
  return Response.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
}
