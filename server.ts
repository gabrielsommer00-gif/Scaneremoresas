import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  NeedsManualIdentificationError,
  runModuleAIdentify,
} from './server/modules/moduleA_identify.ts';
import { runModuleBSearch } from './server/modules/moduleB_search.ts';
import { extractSinglePage, runModuleCExtract } from './server/modules/moduleC_extract.ts';
import { runModuleDOrganize } from './server/modules/moduleD_organize.ts';
import { getAIArchitectProvider } from './server/modules/moduleE_architect.ts';
import { buildBusinessIdentity } from './server/utils/relevanceFilter.ts';
import { assertSafeExternalUrl } from './server/utils/urlSafety.ts';
import { ConsolidatedDossier, ScanStreamEvent } from './src/types/scanner.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function writeSseEvent(res: Response, event: ScanStreamEvent) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'vira-scanner-3d' });
  });

  /**
   * MÓDULOS A, B, C, D (Pesquisa Independente — ZERO IA)
   * Executa via streaming SSE para atualização em tempo real do progresso e das fontes.
   */
  app.post('/api/scan/research', async (req: Request, res: Response) => {
    const mapsUrl = typeof req.body?.mapsUrl === 'string' ? req.body.mapsUrl.trim() : '';
    const businessNameOverride =
      typeof req.body?.businessNameOverride === 'string'
        ? req.body.businessNameOverride.trim().slice(0, 200)
        : '';
    const copiedGoogleContent =
      typeof req.body?.copiedGoogleContent === 'string'
        ? req.body.copiedGoogleContent.trim().slice(0, 4000)
        : '';

    if (!mapsUrl && !businessNameOverride && !copiedGoogleContent) {
      res.status(400).json({ error: 'Informe um link do Google, nome da empresa ou conteúdo copiado.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    try {
      // MÓDULO A — IDENTIFICAÇÃO
      writeSseEvent(res, {
        type: 'stage',
        stage: 'module_a',
        progress: 12,
        message: 'Módulo A: Identificando formato do link, resolvendo redirecionamentos e extraindo dados...',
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

      const moduleA = await runModuleAIdentify(mapsUrl || businessNameOverride || copiedGoogleContent, {
        businessNameOverride,
        copiedGoogleContent,
      });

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
        writeSseEvent(res, {
          type: 'engine',
          engine: engProgress,
        });
      });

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
      const accessibleCount = moduleC.extractedPages.filter((p) => p.status === 'accessible').length;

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
        message: 'Módulo D: Consolidando fontes, removendo duplicidades e verificando divergências...',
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
        const msg = err instanceof Error ? err.message : 'Erro interno durante a pesquisa independente.';
        writeSseEvent(res, {
          type: 'error',
          stage: 'error',
          error: msg,
        });
      }
    } finally {
      res.end();
    }
  });

  /**
   * MÓDULOS C + D — COMPLEMENTAÇÃO MANUAL / LINKS ALTERNATIVOS (ZERO IA)
   * Permite adicionar links públicos alternativos ou informações confirmadas quando sites bloquearem acesso.
   */
  app.post('/api/scan/supplement', async (req: Request, res: Response) => {
    try {
      const dossier = req.body?.dossier as ConsolidatedDossier | undefined;
      const rawUrls = Array.isArray(req.body?.additionalUrls)
        ? (req.body.additionalUrls as unknown[]).filter((u): u is string => typeof u === 'string')
        : [];
      const manualNotes =
        typeof req.body?.manualNotes === 'string' ? req.body.manualNotes.trim().slice(0, 4000) : '';

      if (!dossier || !dossier.moduleA || !dossier.moduleB || !dossier.moduleC) {
        res.status(400).json({ error: 'Dossiê base inválido.' });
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

      res.json({ dossier: updatedDossier });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar links complementares.';
      res.status(400).json({ error: msg });
    }
  });

  /**
   * MÓDULO E — INTELIGÊNCIA ARTIFICIAL (EXCLUSIVAMENTE NA ETAPA FINAL)
   * Recebe apenas o dossiê consolidado pelo Módulo D e gera o Relatório Arquitetônico + Prompt Final.
   */
  app.post('/api/scan/architect', async (req: Request, res: Response) => {
    try {
      const dossier = req.body?.dossier as ConsolidatedDossier | undefined;
      if (!dossier || !dossier.moduleA || !dossier.company) {
        res.status(400).json({ error: 'Dossiê consolidado ausente para o Módulo E.' });
        return;
      }

      const provider = getAIArchitectProvider();
      const proposal = await provider.generateArchitecture(dossier);
      res.json({ proposal });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao gerar projeto arquitetônico no Módulo E.';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VIRA SCANNER 3D server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
