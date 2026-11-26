import type { NodeHttpRequest, NodeHttpResponse } from '../../server/handlers.ts';
import { handleScanSupplement } from '../../server/handlers.ts';

export const config = {
  maxDuration: 60,
};

export default async function handler(req: NodeHttpRequest, res: NodeHttpResponse) {
  await handleScanSupplement(req, res);
}
