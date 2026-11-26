import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Download,
  FileText,
  Layers,
  Loader2,
  RotateCcw,
  ScanSearch,
  Terminal,
} from 'lucide-react';
import { ArchitecturalReportView } from './components/ArchitecturalReportView';
import { DossierView, formatRawDossierText } from './components/DossierView';
import { FinalPromptView } from './components/FinalPromptView';
import { PipelineTracker } from './components/PipelineTracker';
import { Scanner3DStage } from './components/Scanner3DStage';
import { copyTextWithFallback } from './components/report/ReportPrimitives';
import {
  ArchitecturalProposal,
  ConsolidatedDossier,
  EngineProgress,
  FallbackInfo,
  PipelineStage,
  ScanStreamEvent,
  SourceRecord,
} from './types/scanner';
import { formatFullReportText } from './utils/reportFormatter';

type ActiveTab = 'report' | 'prompt' | 'dossier';

const SESSION_STORAGE_KEY = 'vira_scanner_session_v1';

const INITIAL_ENGINES: EngineProgress[] = [
  {
    engine: 'google_maps',
    label: 'Google Maps',
    status: 'pending',
    detail: 'Aguardando link inicial da empresa.',
    itemsFound: 0,
  },
  {
    engine: 'google_search',
    label: 'Google Search',
    status: 'pending',
    detail: 'Mecanismo principal de pesquisa.',
    itemsFound: 0,
  },
  {
    engine: 'bing_search',
    label: 'Bing Search',
    status: 'pending',
    detail: 'Mecanismo complementar de pesquisa.',
    itemsFound: 0,
  },
  {
    engine: 'brave_search',
    label: 'Brave Search',
    status: 'pending',
    detail: 'Mecanismo alternativo de pesquisa.',
    itemsFound: 0,
  },
  {
    engine: 'web_extractor',
    label: 'Extrator de Páginas',
    status: 'pending',
    detail: 'Leitura direta de HTML, metadados e contatos.',
    itemsFound: 0,
  },
  {
    engine: 'cnpj_registry',
    label: 'Receita / BrasilAPI CNPJ',
    status: 'pending',
    detail: 'Consulta pública automática quando há CNPJ.',
    itemsFound: 0,
  },
];

async function parseErrorResponse(response: Response, fallbackMsg: string): Promise<{
  message: string;
  code?: string;
  retryable?: boolean;
}> {
  const rawText = await response.text().catch(() => '');
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText) as {
        error?: string;
        code?: string;
        retryable?: boolean;
      };
      if (parsed?.error) {
        return {
          message: parsed.error,
          code: parsed.code,
          retryable: parsed.retryable,
        };
      }
    } catch {
      // Non-JSON error body (e.g., HTML 404/502/504 from proxy/serverless)
    }
  }

  if (response.status === 404 || response.status === 405) {
    return {
      message: `Rota de API indisponível (HTTP ${response.status}). Verifique a configuração das funções /api no servidor.`,
      retryable: false,
    };
  }
  if (response.status === 503) {
    return {
      message:
        'Erro 503 no Gemini: serviço temporariamente sobrecarregado. Os dados coletados foram preservados.',
      code: 'GEMINI_503_OVERLOADED',
      retryable: true,
    };
  }
  if (response.status === 429) {
    return {
      message:
        'Erro 429 no Gemini: limite de requisições temporariamente atingido. Os dados coletados foram preservados.',
      code: 'GEMINI_429_RATE_LIMIT',
      retryable: true,
    };
  }
  if (response.status === 504) {
    return {
      message:
        'Tempo limite do servidor excedido (HTTP 504). Os dados já coletados foram preservados — tente novamente.',
      retryable: true,
    };
  }

  return {
    message: `${fallbackMsg} (HTTP ${response.status})`,
    retryable: response.status >= 500,
  };
}

export default function App() {
  const [mapsUrl, setMapsUrl] = useState('');
  const [stage, setStage] = useState<PipelineStage>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [engines, setEngines] = useState<EngineProgress[]>(INITIAL_ENGINES);
  const [dossier, setDossier] = useState<ConsolidatedDossier | null>(null);
  const [proposal, setProposal] = useState<ArchitecturalProposal | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dossier');
  const [isSupplementing, setIsSupplementing] = useState(false);
  const [fallbackInfo, setFallbackInfo] = useState<FallbackInfo | null>(null);
  const [showManualAlt, setShowManualAlt] = useState(false);
  const [manualBusinessName, setManualBusinessName] = useState('');
  const [copiedGoogleContent, setCopiedGoogleContent] = useState('');
  const [quickCopiedArea, setQuickCopiedArea] = useState<ActiveTab | null>(null);

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const detailViewRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);

  // Restore last completed or interrupted research session safely
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as {
        mapsUrl?: string;
        dossier?: ConsolidatedDossier | null;
        proposal?: ArchitecturalProposal | null;
      };
      if (parsed.dossier) {
        setMapsUrl(parsed.mapsUrl || parsed.dossier.moduleA.inputUrl || '');
        setDossier(parsed.dossier);
        if (parsed.dossier.moduleB?.engineStatuses?.length) {
          setEngines(parsed.dossier.moduleB.engineStatuses);
        }
        if (parsed.proposal) {
          setProposal(parsed.proposal);
          setStage('completed');
          setProgress(100);
          setActiveTab('report');
          setStatusMessage(
            'Pesquisa anterior restaurada com os três resultados disponíveis.'
          );
        } else {
          setStage('module_e_error');
          setProgress(80);
          setActiveTab('dossier');
          setStatusMessage(
            'Dados da pesquisa sem IA restaurados. Execute o Módulo E (Gemini) para gerar o relatório e os prompts.'
          );
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);

  // Persist non-secret public research dossier & proposal so failures never lose collected data
  useEffect(() => {
    if (!dossier) return;
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ mapsUrl, dossier, proposal })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [mapsUrl, dossier, proposal]);

  const isRunning =
    stage === 'module_a' ||
    stage === 'module_b' ||
    stage === 'module_c' ||
    stage === 'module_d' ||
    stage === 'module_e';

  const upsertEngine = (incoming: EngineProgress) => {
    setEngines((prev) => {
      const idx = prev.findIndex((e) => e.engine === incoming.engine);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = incoming;
        return next;
      }
      return [...prev, incoming];
    });
  };

  const runModuleE = async (
    targetDossier: ConsolidatedDossier,
    options?: { skipLockCheck?: boolean }
  ) => {
    if (!options?.skipLockCheck && inFlightRef.current) return;
    inFlightRef.current = true;

    setErrorMessage(null);
    setStage('module_e');
    setProgress(85);
    setStatusMessage(
      'Módulo E: Interpretando dados consolidados com Gemini para gerar o projeto arquitetônico e os prompts...'
    );

    const clientBackoffsMs = [2500, 5000];
    const maxClientAttempts = clientBackoffsMs.length + 1;

    try {
      for (let attempt = 1; attempt <= maxClientAttempts; attempt++) {
        const archRes = await fetch('/api/scan/architect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dossier: targetDossier }),
        });

        if (archRes.ok) {
          const archData = (await archRes.json().catch(() => ({}))) as {
            proposal?: ArchitecturalProposal;
          };
          if (archData.proposal) {
            setProposal(archData.proposal);
            setStage('completed');
            setProgress(100);
            setStatusMessage(
              'Análise concluída: Relatório Arquitetônico, Prompts de Construção e Dados sem IA prontos.'
            );
            setActiveTab('report');
            return;
          }
        }

        const errInfo = await parseErrorResponse(
          archRes,
          'Falha temporária ao gerar o relatório arquitetônico no Módulo E (Gemini).'
        );

        const isRetryableStatus =
          archRes.status === 503 ||
          archRes.status === 429 ||
          Boolean(errInfo.retryable);

        if (isRetryableStatus && attempt < maxClientAttempts) {
          const waitMs = clientBackoffsMs[attempt - 1] ?? 4000;
          setStatusMessage(
            `Gemini retornou ${archRes.status || 'instabilidade temporária'}. Nova tentativa automática ${attempt + 1}/${maxClientAttempts} em ${Math.round(waitMs / 1000)}s (dados preservados)...`
          );
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }

        throw new Error(errInfo.message);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro temporário no Módulo E (Gemini). Os dados coletados foram preservados.';
      setErrorMessage(msg);
      setStage('module_e_error');
      setProgress(80);
      setStatusMessage(
        'Módulos A–D concluídos e preservados. O Módulo E (Gemini) falhou e pode ser retomado sem refazer a pesquisa.'
      );
      setActiveTab('dossier');
    } finally {
      if (!options?.skipLockCheck) {
        inFlightRef.current = false;
      }
    }
  };

  const handleRetryModuleE = async () => {
    if (!dossier || inFlightRef.current || isRunning) return;
    await runModuleE(dossier);
  };

  const startResearchPipeline = async (payload: {
    mapsUrl: string;
    businessNameOverride?: string;
    copiedGoogleContent?: string;
  }) => {
    if (inFlightRef.current || isRunning) return;
    inFlightRef.current = true;

    setErrorMessage(null);
    setFallbackInfo(null);
    setDossier(null);
    setProposal(null);
    setEngines(INITIAL_ENGINES);
    setStage('module_a');
    setProgress(10);
    setStatusMessage('Iniciando pipeline independente (Módulos A–D sem IA)...');
    setActiveTab('dossier');

    try {
      const response = await fetch('/api/scan/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok || !response.body) {
        const errInfo = await parseErrorResponse(
          response,
          'Erro ao iniciar pesquisa no servidor.'
        );
        throw new Error(errInfo.message);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let collectedDossier: ConsolidatedDossier | null = null;
      let triggeredFallback = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n\n');
        buffer = lines.pop() ?? '';

        for (const chunk of lines) {
          const dataLine = chunk
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!dataLine) continue;

          const event = JSON.parse(dataLine.slice(6)) as ScanStreamEvent;
          if (event.type === 'stage' && event.stage) {
            setStage(event.stage);
            if (typeof event.progress === 'number') setProgress(event.progress);
            if (event.message) setStatusMessage(event.message);
          } else if (event.type === 'engine' && event.engine) {
            upsertEngine(event.engine);
          } else if (event.type === 'dossier' && event.dossier) {
            collectedDossier = event.dossier;
            setDossier(event.dossier);
            if (typeof event.progress === 'number') setProgress(event.progress);
          } else if (event.type === 'needs_fallback' && event.fallbackInfo) {
            triggeredFallback = true;
            setFallbackInfo(event.fallbackInfo);
            setShowManualAlt(true);
            setProgress(0);
            setStage('error');
            setStatusMessage(
              'Link não pôde ser resolvido automaticamente; informe o nome ou conteúdo copiado do Google.'
            );
          } else if (event.type === 'error') {
            throw new Error(event.error || 'Erro durante a pesquisa independente.');
          }
        }
      }

      if (triggeredFallback) {
        return;
      }

      if (!collectedDossier) {
        throw new Error('A pesquisa foi encerrada sem retornar um dossiê consolidado.');
      }

      setShowManualAlt(false);
      await runModuleE(collectedDossier, { skipLockCheck: true });
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado na análise.';
      setErrorMessage(msg);
      setStage('error');
      setProgress(0);
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || isRunning) return;
    const trimmed = mapsUrl.trim();
    if (!trimmed) {
      setErrorMessage(
        'Cole um link do Google (share.google, maps.app.goo.gl, google.com/maps, goo.gl) ou texto compartilhado.'
      );
      return;
    }
    await startResearchPipeline({ mapsUrl: trimmed });
  };

  const handleFallbackAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || isRunning) return;
    const name = manualBusinessName.trim();
    const content = copiedGoogleContent.trim();
    if (!name && !content) {
      setErrorMessage('Informe o nome da empresa ou cole o conteúdo copiado do Google.');
      return;
    }
    await startResearchPipeline({
      mapsUrl: mapsUrl.trim(),
      businessNameOverride: name,
      copiedGoogleContent: content,
    });
  };

  const handleSupplementSubmit = async (additionalUrls: string[], manualNotes: string) => {
    if (!dossier || inFlightRef.current || isRunning) return;
    inFlightRef.current = true;
    setIsSupplementing(true);
    setErrorMessage(null);

    try {
      const supRes = await fetch('/api/scan/supplement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dossier, additionalUrls, manualNotes }),
      });

      if (!supRes.ok) {
        const errInfo = await parseErrorResponse(
          supRes,
          'Não foi possível extrair os links adicionais.'
        );
        throw new Error(errInfo.message);
      }

      const supData = (await supRes.json()) as {
        dossier?: ConsolidatedDossier;
      };

      if (!supData.dossier) {
        throw new Error('Não foi possível consolidar os links adicionais.');
      }

      setDossier(supData.dossier);
      await runModuleE(supData.dossier, { skipLockCheck: true });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Falha ao reprocessar fontes complementares.';
      setErrorMessage(msg);
    } finally {
      setIsSupplementing(false);
      inFlightRef.current = false;
    }
  };

  const handleReset = () => {
    if (inFlightRef.current || isRunning) return;
    setMapsUrl('');
    setStage('idle');
    setProgress(0);
    setStatusMessage('');
    setErrorMessage(null);
    setFallbackInfo(null);
    setShowManualAlt(false);
    setManualBusinessName('');
    setCopiedGoogleContent('');
    setEngines(INITIAL_ENGINES);
    setDossier(null);
    setProposal(null);
    setActiveTab('dossier');
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const openArea = (tab: ActiveTab) => {
    setActiveTab(tab);
    setTimeout(() => {
      detailViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleQuickCopyArea = async (area: ActiveTab) => {
    let text = '';
    if (area === 'report' && proposal) {
      text = formatFullReportText(proposal, dossier);
    } else if (area === 'prompt' && proposal) {
      text = proposal.finalConstructionPrompt;
    } else if (area === 'dossier' && dossier) {
      text = formatRawDossierText(dossier);
    }
    if (!text) return;
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setQuickCopiedArea(area);
      setTimeout(() => setQuickCopiedArea(null), 2000);
    }
  };

  const handleExportDossierJson = () => {
    if (!dossier) return;
    const name = dossier.company.nomeComercial[0]?.value || dossier.moduleA.businessName || 'empresa';
    const slug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dados-pesquisa-sem-ia-${slug || 'empresa'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportPromptMd = () => {
    if (!proposal) return;
    const name = dossier?.moduleA.businessName || proposal.appConcept.appNameSuggestion || 'empresa';
    const slug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([proposal.finalConstructionPrompt], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prompt-construcao-${slug || 'empresa'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const liveSources: SourceRecord[] = dossier?.sources ?? [];

  return (
    <div className="min-h-screen bg-[#070B12] text-slate-100">
      {/* Top Bar Contract: 3 zones, single line, compact height <= 56px */}
      <header className="sticky top-0 z-40 h-14 border-b border-slate-800/80 bg-[#070B12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#entrada"
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            VIRA SCANNER 3D
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a
              href="#entrada"
              className="transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              Entrada
            </a>
            <a
              href="#fontes"
              className="transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              Fontes
            </a>
            {proposal && (
              <>
                <button
                  type="button"
                  onClick={() => openArea('report')}
                  className="transition-colors hover:text-white whitespace-nowrap shrink-0"
                >
                  Relatório
                </button>
                <button
                  type="button"
                  onClick={() => openArea('prompt')}
                  className="transition-colors hover:text-white whitespace-nowrap shrink-0"
                >
                  Prompts
                </button>
              </>
            )}
            {dossier && (
              <button
                type="button"
                onClick={() => openArea('dossier')}
                className="transition-colors hover:text-white whitespace-nowrap shrink-0"
              >
                Dados sem IA
              </button>
            )}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleReset}
              disabled={isRunning}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Nova Análise
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
        {/* Hero & Command Input */}
        <section id="entrada" className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="vira-card-3d flex flex-col justify-between rounded-2xl border border-slate-800/80 p-5 sm:p-7 lg:col-span-7">
            <div>
              <p className="text-xs font-medium text-cyan-300">
                Arquiteto Inteligente de Aplicativos
              </p>
              <h1
                className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Transforme um link do Google Maps em arquitetura completa de aplicativo
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
                Pesquisa empresarial independente em múltiplos mecanismos (Google, Bing e Brave), extração direta de páginas públicas e geração do projeto arquitetônico com prompt único de construção.
              </p>
            </div>

            <form onSubmit={handleAnalyze} className="mt-6 space-y-3">
              <label htmlFor="maps-url-input" className="block text-xs font-medium text-slate-300">
                Link compartilhado do Google ou texto do Google Maps
              </label>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Compass className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="maps-url-input"
                    type="text"
                    required
                    value={mapsUrl}
                    onChange={(e) => setMapsUrl(e.target.value)}
                    disabled={isRunning}
                    placeholder="https://share.google/... , https://maps.app.goo.gl/... ou texto compartilhado"
                    className="min-h-[48px] w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isRunning}
                  className="vira-button-3d inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-6 py-3 text-sm font-bold text-slate-950 transition-transform hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <ScanSearch className="h-4 w-4" />
                  {isRunning ? 'ANALISANDO...' : 'ANALISAR EMPRESA'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <p>
                  Aceita <span className="font-mono text-slate-300">share.google</span>,{' '}
                  <span className="font-mono text-slate-300">google.com/maps</span>,{' '}
                  <span className="font-mono text-slate-300">maps.google.com</span>,{' '}
                  <span className="font-mono text-slate-300">maps.app.goo.gl</span>,{' '}
                  <span className="font-mono text-slate-300">goo.gl/maps</span> e textos compartilhados.
                </p>

                <button
                  type="button"
                  onClick={() => setShowManualAlt((v) => !v)}
                  className="text-cyan-300 hover:underline whitespace-nowrap shrink-0"
                >
                  {showManualAlt
                    ? 'Ocultar busca alternativa'
                    : 'Pesquisar por nome ou texto copiado'}
                </button>
              </div>
            </form>

            {showManualAlt && (
              <form
                onSubmit={handleFallbackAnalyze}
                className="mt-4 space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/5 p-4"
              >
                <div>
                  <h2 className="text-sm font-semibold text-amber-200">
                    {fallbackInfo
                      ? `Alternativa para ${fallbackInfo.detectedFormat}`
                      : 'Pesquisa alternativa pelo nome ou conteúdo copiado do Google'}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {fallbackInfo
                      ? `${fallbackInfo.reason} Informe abaixo o nome da empresa ou cole os dados copiados da ficha no Google para iniciar a pesquisa independente.`
                      : 'Caso prefira ou o link compartilhado esteja restrito, informe o nome da empresa ou cole o conteúdo copiado do Google.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="fallback-name"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Nome da empresa (e cidade, se souber)
                    </label>
                    <input
                      id="fallback-name"
                      type="text"
                      value={manualBusinessName}
                      onChange={(e) => setManualBusinessName(e.target.value)}
                      disabled={isRunning}
                      placeholder="Ex.: Padaria Bella Paulista São Paulo"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fallback-content"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Ou conteúdo copiado do Google
                    </label>
                    <textarea
                      id="fallback-content"
                      rows={2}
                      value={copiedGoogleContent}
                      onChange={(e) => setCopiedGoogleContent(e.target.value)}
                      disabled={isRunning}
                      placeholder="Cole título, endereço, telefone ou horário copiado..."
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isRunning}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <ScanSearch className="h-4 w-4" />
                    CONTINUAR PESQUISA INDEPENDENTE
                  </button>
                </div>
              </form>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <p className="leading-relaxed">{errorMessage}</p>
                </div>

                {stage === 'module_e_error' && dossier ? (
                  <button
                    type="button"
                    onClick={handleRetryModuleE}
                    disabled={isRunning}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tentar Novamente Módulo E (Gemini)
                  </button>
                ) : (
                  stage === 'error' &&
                  mapsUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => startResearchPipeline({ mapsUrl: mapsUrl.trim() })}
                      disabled={isRunning}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/30 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Tentar Novamente
                    </button>
                  )
                )}
              </div>
            )}
          </div>

          {/* Right: 3D Scanner Stage */}
          <div className="flex flex-col justify-between lg:col-span-5">
            <Scanner3DStage
              stage={stage}
              progress={progress}
              businessName={dossier?.moduleA.businessName}
            />
          </div>
        </section>

        {/* Pipeline & Real Sources Tracker */}
        <div id="fontes">
          <PipelineTracker
            stage={stage}
            engines={engines}
            sources={liveSources}
            queriesExecuted={dossier?.moduleB.queriesExecuted}
            statusMessage={statusMessage}
          />
        </div>

        {/* ================================================================= */}
        {/* ORGANIZED RESULTS WORKSPACE: 3 INDEPENDENT AREAS                  */}
        {/* ================================================================= */}
        {(dossier || proposal) && (
          <section ref={resultsRef} className="space-y-6 pt-2">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-800 pb-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                  Central de Resultados Independentes
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Acesse cada entrega separadamente: os dados coletados sem IA permanecem preservados e independentes das propostas geradas pela inteligência artificial.
                </p>
              </div>
            </div>

            {/* 3 Independent Areas Hub */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* ÁREA 1 — RELATÓRIO ARQUITETÔNICO */}
              <article
                className={`vira-card-3d flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  activeTab === 'report' && proposal
                    ? 'border-cyan-500/70'
                    : 'border-slate-800/85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      ÁREA 1
                    </span>
                    {proposal ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Disponível (15 capítulos)
                      </span>
                    ) : stage === 'module_e' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Gerando com Gemini...
                      </span>
                    ) : stage === 'module_e_error' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Pendente (dados preservados)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        Aguardando Módulo E
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-bold text-white">
                    Relatório Arquitetônico
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Dossiê empresarial completo em 15 capítulos com identificação, análise comercial, paleta HEX, arquitetura das telas e plano de implementação.
                  </p>
                </div>

                <div className="mt-5 space-y-2.5 pt-3 border-t border-slate-800/80">
                  {proposal ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openArea('report')}
                        className="vira-button-3d inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-transform hover:brightness-105 whitespace-nowrap"
                      >
                        <Layers className="h-4 w-4" />
                        ABRIR RELATÓRIO COMPLETO
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickCopyArea('report')}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
                      >
                        {quickCopiedArea === 'report' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            Relatório Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar Relatório Completo
                          </>
                        )}
                      </button>
                    </>
                  ) : stage === 'module_e_error' && dossier ? (
                    <button
                      type="button"
                      onClick={handleRetryModuleE}
                      disabled={isRunning}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      TENTAR NOVAMENTE MÓDULO E
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed whitespace-nowrap"
                    >
                      <Layers className="h-4 w-4" />
                      ABRIR RELATÓRIO COMPLETO
                    </button>
                  )}
                </div>
              </article>

              {/* ÁREA 2 — PROMPTS DE CONSTRUÇÃO */}
              <article
                className={`vira-card-3d flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  activeTab === 'prompt' && proposal
                    ? 'border-cyan-500/70'
                    : 'border-slate-800/85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      ÁREA 2
                    </span>
                    {proposal ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Disponível (Único + Módulos)
                      </span>
                    ) : stage === 'module_e' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Gerando prompts...
                      </span>
                    ) : stage === 'module_e_error' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Pendente (Erro IA)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        Aguardando Módulo E
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-bold text-white">
                    Prompts de Construção
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Prompts estruturados para construir o aplicativo, com visualização do prompt único integral e blocos separados por módulos e funcionalidades.
                  </p>
                </div>

                <div className="mt-5 space-y-2.5 pt-3 border-t border-slate-800/80">
                  {proposal ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openArea('prompt')}
                        className="vira-button-3d inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-transform hover:brightness-105 whitespace-nowrap"
                      >
                        <Terminal className="h-4 w-4" />
                        VISUALIZAR E COPIAR PROMPTS
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickCopyArea('prompt')}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
                        >
                          {quickCopiedArea === 'prompt' ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copiar Prompt
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleExportPromptMd}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Exportar .md
                        </button>
                      </div>
                    </>
                  ) : stage === 'module_e_error' && dossier ? (
                    <button
                      type="button"
                      onClick={handleRetryModuleE}
                      disabled={isRunning}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      GERAR PROMPTS COM GEMINI
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed whitespace-nowrap"
                    >
                      <Terminal className="h-4 w-4" />
                      VISUALIZAR E COPIAR PROMPTS
                    </button>
                  )}
                </div>
              </article>

              {/* ÁREA 3 — DADOS DA PESQUISA SEM IA */}
              <article
                className={`vira-card-3d flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  activeTab === 'dossier' && dossier
                    ? 'border-cyan-500/70'
                    : 'border-slate-800/85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-emerald-400">
                      ÁREA 3 · ZERO IA
                    </span>
                    {dossier ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 tabular-nums">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Disponível ({dossier.confirmedFields.length} confirmados)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        Coletando fontes...
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-bold text-white">
                    Dados da Pesquisa sem IA
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Dados originais extraídos das fontes (Google, Bing, Brave, site e CNPJ), organizados por fonte, links, campos encontrados, ausentes e pendentes.
                  </p>
                </div>

                <div className="mt-5 space-y-2.5 pt-3 border-t border-slate-800/80">
                  {dossier ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openArea('dossier')}
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/60 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/25 whitespace-nowrap"
                      >
                        <FileText className="h-4 w-4" />
                        ABRIR DADOS ORIGINAIS
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickCopyArea('dossier')}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
                        >
                          {quickCopiedArea === 'dossier' ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copiar Dados
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleExportDossierJson}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Exportar JSON
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed whitespace-nowrap"
                    >
                      <FileText className="h-4 w-4" />
                      ABRIR DADOS ORIGINAIS
                    </button>
                  )}
                </div>
              </article>
            </div>

            {/* Active Area Content Container */}
            <div id="area-detalhes-resultado" ref={detailViewRef} className="scroll-mt-20 pt-2">
              {activeTab === 'report' && proposal && (
                <ArchitecturalReportView
                  proposal={proposal}
                  dossier={dossier}
                  onGoToPrompt={() => openArea('prompt')}
                />
              )}

              {activeTab === 'prompt' && proposal && (
                <FinalPromptView
                  promptText={proposal.finalConstructionPrompt}
                  businessName={dossier?.moduleA.businessName || proposal.appConcept.appNameSuggestion}
                  proposal={proposal}
                  dossier={dossier}
                />
              )}

              {activeTab === 'dossier' && dossier && (
                <DossierView
                  dossier={dossier}
                  onSupplementSubmit={handleSupplementSubmit}
                  isSupplementing={isSupplementing}
                />
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          VIRA SCANNER 3D · Pesquisa independente nos Módulos A–D · Arquitetura IA exclusivamente no Módulo E
        </div>
      </footer>
    </div>
  );
}
