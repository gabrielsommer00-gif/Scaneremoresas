import type { NodeHttpRequest, NodeHttpResponse } from '../server/handlers.ts';
import { handleHealth } from '../server/handlers.ts';

export const config = {
  maxDuration: 15,
};

export default async function handler(req: NodeHttpRequest, res: NodeHttpResponse) {
  await handleHealth(req, res);
}
