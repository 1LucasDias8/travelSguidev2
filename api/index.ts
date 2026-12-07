import type { IncomingMessage, ServerResponse } from "http";
import { getExpressApp } from "./_server.mjs";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getExpressApp();
  return app(req as any, res as any);
}
