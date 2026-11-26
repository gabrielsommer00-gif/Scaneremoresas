import type { NodeHttpRequest, NodeHttpResponse } from '../../server/handlers.ts';
import { handleScanResearch } from '../../server/handlers.ts';

export const config = {
  maxDuration: 60,
};

export default async function handler(req: NodeHttpRequest, res: NodeHttpResponse) {
  await handleScanResearch(req, res);
}
