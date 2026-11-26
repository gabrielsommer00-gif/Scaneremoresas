import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  NeedsManualIdentificationError,
  runModuleAIdentify,
} from './modules/moduleA_identify.ts';
import { runModuleBSearch } from './modules/moduleB_search.ts';
import { extractSinglePage, runModuleCExtract } from './modules/moduleC_extract.ts';
import { runModuleDOrganize } from './modules/moduleD_organize.ts';
import {
  GeminiApiError,
  getAIArchitectProvider,
} from './modules/moduleE_architect.ts';
import { buildBusinessIdentity } from './utils/relevanceFilter.ts';
import { assertSafeExternalUrl } from './utils/urlSafety.ts';
import { ConsolidatedDossier, ScanStreamEvent } from '../src/types/scanner.ts';

export type NodeHttpRequest = IncomingMessage & {
  body?: unknown;
};

export type NodeHttpResponse = ServerResponse & {
  flushHeaders?: () => void;
};

const MAX_BODY_BYTES = 2 * 1024 * 1024;

function sendJson(res: NodeHttpResponse, statusCode: number, payload: unknown) {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: NodeHttpRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      throw new Error('Corpo JSON inválido.');
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Payload excedeu o limite máximo permitido (2MB).'));
        return;
      }
      chunks.push(Buffer.from(chunk));
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        reject(new Error('Corpo da requisição não é um JSON válido.'));
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

function writeSseEvent(res: NodeHttpResponse, event: ScanStreamEvent) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

export async function handleHealth(req: NodeHttpRequest, res: NodeHttpResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Método não permitido. Use GET.' });
    return;
  }

  const hasGeminiKey = Boolean(
    (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  );

  sendJson(res, 200, {
    ok: true,
    service: 'vira-scanner-3d',
    runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-express',
    geminiConfigured: hasGeminiKey,
  });
}

export async function handleScanResearch(req: NodeHttpRequest, res: NodeHttpResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao ler dados da requisição.';
    sendJson(res, 400, { error: msg });
    return;
  }

  const mapsUrl = typeof body?.mapsUrl === 'string' ? body.mapsUrl.trim() : '';
  const businessNameOverride =
    typeof body?.businessNameOverride === 'string'
      ? body.businessNameOverride.trim().slice(0, 200)
      : '';
  const copiedGoogleContent =
    typeof body?.copiedGoogleContent === 'string'
      ? body.copiedGoogleContent.trim().slice(0, 4000)
      : '';

  if (!mapsUrl && !businessNameOverride && !copiedGoogleContent) {
    sendJson(res, 400, {
      error: 'Informe um link do Google, nome da empresa ou conteúdo copiado.',
    });
    return;
  }

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  try {
    // MÓDULO A — IDENTIFICAÇÃO
    writeSseEvent(res, {
      type: 'stage',
      stage: 'module_a',
      progress: 12,
      message:
        'Módulo A: Identificando formato do link, resolvendo redirecionamentos e extraindo dados...',
    });
    writeSseEvent(res, {
      type: 'engine',
      engine: {
        engine: 'google_maps',
        label: 'Google Maps / Share',
        status: 'running',
        detail: 'Identificando formato e resolvendo redirecionamentos do Google...',
        itemsFound: 0,
      },
    });

    const moduleA = await runModuleAIdentify(
      mapsUrl || businessNameOverride || copiedGoogleContent,
      {
        businessNameOverride,
        copiedGoogleContent,
      }
    );
    if (clientClosed) return;

    writeSseEvent(res, {
      type: 'engine',
      engine: {
        engine: 'google_maps',
        label: 'Google Maps / Share',
        status: moduleA.mapsStatus,
        detail: `${moduleA.businessName}${moduleA.detectedFormat ? ` (${moduleA.detectedFormat})` : ''} — ${moduleA.mapsNote}`,
        itemsFound: moduleA.businessName ? 1 : 0,
      },
    });

    // MÓDULO B — MECANISMOS DE PESQUISA
    writeSseEvent(res, {
      type: 'stage',
      stage: 'module_b',
      progress: 34,
      message: `Módulo B: Pesquisando "${moduleA.businessName}" no Google, Bing e Brave...`,
    });

    const moduleB = await runModuleBSearch(moduleA, (engProgress) => {
      if (!clientClosed) {
        writeSseEvent(res, {
          type: 'engine',
          engine: engProgress,
        });
      }
    });
    if (clientClosed) return;

    // MÓDULO C — EXTRAÇÃO
    writeSseEvent(res, {
      type: 'stage',
      stage: 'module_c',
      progress: 64,
      message: `Módulo C: Extraindo dados de ${Math.min(moduleB.results.length, 7)} página(s) pública(s) e checando CNPJ...`,
    });
    writeSseEvent(res, {
      type: 'engine',
      engine: {
        engine: 'web_extractor',
        label: 'Extrator de Páginas',
        status: 'running',
        detail: 'Lendo metadados, JSON-LD, textos e contatos públicos...',
        itemsFound: 0,
      },
    });

    const moduleC = await runModuleCExtract(moduleA, moduleB);
    if (clientClosed) return;

    const accessibleCount = moduleC.extractedPages.filter(
      (p) => p.status === 'accessible'
    ).length;

    writeSseEvent(res, {
      type: 'engine',
      engine: {
        engine: 'web_extractor',
        label: 'Extrator de Páginas',
        status: accessibleCount > 0 ? 'success' : 'blocked',
        detail: `${accessibleCount} página(s) extraída(s) · ${moduleC.blockedUrls.length} bloqueada(s) ou indisponível(is).`,
        itemsFound: accessibleCount,
      },
    });

    writeSseEvent(res, {
      type: 'engine',
      engine: {
        engine: 'cnpj_registry',
        label: 'Receita / BrasilAPI CNPJ',
        status: moduleC.cnpjData ? 'success' : 'skipped',
        detail: moduleC.cnpjData
          ? `CNPJ ${moduleC.cnpjData.cnpj} validado (${moduleC.cnpjData.situacaoCadastral}).`
          : 'Nenhum CNPJ público identificado nas fontes iniciais.',
        itemsFound: moduleC.cnpjData ? 1 : 0,
      },
    });

    // MÓDULO D — ORGANIZAÇÃO
    writeSseEvent(res, {
      type: 'stage',
      stage: 'module_d',
      progress: 82,
      message:
        'Módulo D: Consolidando fontes, removendo duplicidades e verificando divergências...',
    });

    const dossier = runModuleDOrganize({
      moduleA,
      moduleB,
      moduleC,
      manualNotes: copiedGoogleContent || undefined,
    });

    writeSseEvent(res, {
      type: 'dossier',
      progress: 80,
      dossier,
    });
  } catch (err) {
    if (err instanceof NeedsManualIdentificationError) {
      writeSseEvent(res, {
        type: 'engine',
        engine: {
          engine: 'google_maps',
          label: 'Google Maps / Share',
          status: 'blocked',
          detail: err.reason,
          itemsFound: 0,
        },
      });
      writeSseEvent(res, {
        type: 'needs_fallback',
        stage: 'error',
        fallbackInfo: {
          detectedFormat: err.detectedFormat,
          originalInput: err.originalInput,
          resolvedUrl: err.resolvedUrl,
          reason: err.reason,
        },
      });
    } else {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro interno durante a pesquisa independente.';
      console.error('[VIRA SCANNER] /api/scan/research error:', err);
      writeSseEvent(res, {
        type: 'error',
        stage: 'error',
        error: msg,
      });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
}

export async function handleScanSupplement(req: NodeHttpRequest, res: NodeHttpResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const dossier = body?.dossier as ConsolidatedDossier | undefined;
    const rawUrls = Array.isArray(body?.additionalUrls)
      ? (body.additionalUrls as unknown[]).filter((u): u is string => typeof u === 'string')
      : [];
    const manualNotes =
      typeof body?.manualNotes === 'string' ? body.manualNotes.trim().slice(0, 4000) : '';

    if (!dossier || !dossier.moduleA || !dossier.moduleB || !dossier.moduleC) {
      sendJson(res, 400, { error: 'Dossiê base inválido.' });
      return;
    }

    const validUrls: string[] = [];
    for (const raw of rawUrls.slice(0, 5)) {
      const clean = raw.trim();
      if (!clean) continue;
      await assertSafeExternalUrl(clean);
      validUrls.push(clean);
    }

    const identity = buildBusinessIdentity(dossier.moduleA);
    const newExtracted = await Promise.all(
      validUrls.map((url) =>
        extractSinglePage(url, 'user_supplement', identity, {
          relevance: 'CONFIRMADO',
          score: 100,
          reason: 'Link público informado diretamente pelo usuário.',
          isOfficialSource: true,
        })
      )
    );

    const mergedPages = [...dossier.moduleC.extractedPages];
    const mergedBlocked = [...dossier.moduleC.blockedUrls];

    for (const page of newExtracted) {
      const idx = mergedPages.findIndex((p) => p.url === page.url);
      if (idx >= 0) {
        mergedPages[idx] = page;
      } else {
        mergedPages.push(page);
      }
      if (page.status !== 'accessible') {
        mergedBlocked.push({
          url: page.url,
          reason: page.errorReason || 'Bloqueado ou indisponível.',
        });
      }
    }

    const updatedModuleC = {
      ...dossier.moduleC,
      extractedPages: mergedPages,
      blockedUrls: mergedBlocked,
    };

    const mergedUrls = Array.from(
      new Set([...(dossier.userSupplements?.additionalUrls ?? []), ...validUrls])
    );

    const updatedDossier = runModuleDOrganize({
      moduleA: dossier.moduleA,
      moduleB: dossier.moduleB,
      moduleC: updatedModuleC,
      additionalUrls: mergedUrls,
      manualNotes: manualNotes || dossier.userSupplements?.manualNotes || '',
    });

    sendJson(res, 200, { dossier: updatedDossier });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Erro ao processar links complementares.';
    console.error('[VIRA SCANNER] /api/scan/supplement error:', err);
    sendJson(res, 400, { error: msg });
  }
}

export async function handleScanArchitect(req: NodeHttpRequest, res: NodeHttpResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const dossier = body?.dossier as ConsolidatedDossier | undefined;
    if (!dossier || !dossier.moduleA || !dossier.company) {
      sendJson(res, 400, {
        error: 'Dossiê consolidado ausente para o Módulo E.',
        code: 'INVALID_DOSSIER',
        retryable: false,
      });
      return;
    }

    const provider = getAIArchitectProvider();
    const proposal = await provider.generateArchitecture(dossier);
    sendJson(res, 200, { proposal });
  } catch (err) {
    console.error('[VIRA SCANNER] /api/scan/architect error:', err);
    if (err instanceof GeminiApiError) {
      sendJson(res, err.statusCode, {
        error: err.message,
        code: err.code,
        retryable: err.retryable,
      });
      return;
    }

    const msg =
      err instanceof Error
        ? err.message
        : 'Erro ao gerar projeto arquitetônico no Módulo E.';
    sendJson(res, 500, {
      error: msg,
      code: 'GEMINI_INTERNAL_ERROR',
      retryable: false,
    });
  }
}
