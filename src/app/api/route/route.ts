import { handle, json } from "@/lib/server/api";
import { route } from "@/lib/server/routing";
import { routeBody } from "@/lib/schemas";

export const POST = handle(async (req: Request) => {
  const body = routeBody.parse(await req.json());
  return json(await route(body.points, body.mode));
});
