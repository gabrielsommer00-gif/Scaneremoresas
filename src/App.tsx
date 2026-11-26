import { useRef, useState } from 'react';
import {
  AlertCircle,
  Compass,
  FileText,
  Layers,
  RotateCcw,
  ScanSearch,
  Terminal,
} from 'lucide-react';
import { ArchitecturalReportView } from './components/ArchitecturalReportView';
import { DossierView } from './components/DossierView';
import { FinalPromptView } from './components/FinalPromptView';
import { PipelineTracker } from './components/PipelineTracker';
import { Scanner3DStage } from './components/Scanner3DStage';
import {
  ArchitecturalProposal,
  ConsolidatedDossier,
  EngineProgress,
  FallbackInfo,
  PipelineStage,
  ScanStreamEvent,
  SourceRecord,
} from './types/scanner';

type ActiveTab = 'report' | 'prompt' | 'dossier';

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

  const resultsRef = useRef<HTMLDivElement | null>(null);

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

  const runModuleE = async (targetDossier: ConsolidatedDossier) => {
    setErrorMessage(null);
    setStage('module_e');
    setProgress(85);
    setStatusMessage(
      'Módulo E: Interpretando dados consolidados com Gemini para gerar o projeto arquitetônico e o prompt final...'
    );

    try {
      const archRes = await fetch('/api/scan/architect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dossier: targetDossier }),
      });

      const archData = (await archRes.json().catch(() => ({}))) as {
        proposal?: ArchitecturalProposal;
        error?: string;
      };

      if (!archRes.ok || !archData.proposal) {
        throw new Error(
          archData.error ||
            'Falha temporária ao gerar o relatório arquitetônico no Módulo E (Gemini).'
        );
      }

      setProposal(archData.proposal);
      setStage('completed');
      setProgress(100);
      setStatusMessage(
        'Análise concluída: pesquisa documentada, relatório em 15 seções e prompt final prontos.'
      );
      setActiveTab('report');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro temporário no Módulo E (Gemini). Os dados coletados foram preservados.';
      setErrorMessage(msg);
      setStage('module_e_error');
      setProgress(80);
      setStatusMessage(
        'Módulos A–D concluídos e preservados. O Módulo E (Gemini) falhou e pode ser executado novamente.'
      );
      setActiveTab('dossier');
    }
  };

  const handleRetryModuleE = async () => {
    if (!dossier) return;
    await runModuleE(dossier);
  };

  const startResearchPipeline = async (payload: {
    mapsUrl: string;
    businessNameOverride?: string;
    copiedGoogleContent?: string;
  }) => {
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
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || 'Erro ao iniciar pesquisa no servidor.');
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
      await runModuleE(collectedDossier);
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado na análise.';
      setErrorMessage(msg);
      setStage('error');
      setProgress(0);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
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
    if (!dossier) return;
    setIsSupplementing(true);
    setErrorMessage(null);

    try {
      const supRes = await fetch('/api/scan/supplement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dossier, additionalUrls, manualNotes }),
      });

      const supData = (await supRes.json()) as {
        dossier?: ConsolidatedDossier;
        error?: string;
      };

      if (!supRes.ok || !supData.dossier) {
        throw new Error(supData.error || 'Não foi possível extrair os links adicionais.');
      }

      setDossier(supData.dossier);
      await runModuleE(supData.dossier);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Falha ao reprocessar fontes complementares.';
      setErrorMessage(msg);
    } finally {
      setIsSupplementing(false);
    }
  };

  const handleReset = () => {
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
            {dossier && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('dossier');
                  resultsRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="transition-colors hover:text-white whitespace-nowrap shrink-0"
              >
                Dossiê
              </button>
            )}
            {proposal && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('report');
                    resultsRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="transition-colors hover:text-white whitespace-nowrap shrink-0"
                >
                  Arquitetura
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('prompt');
                    resultsRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="transition-colors hover:text-white whitespace-nowrap shrink-0"
                >
                  Prompt Final
                </button>
              </>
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

                {stage === 'module_e_error' && dossier && (
                  <button
                    type="button"
                    onClick={handleRetryModuleE}
                    disabled={isRunning}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tentar Novamente Módulo E (Gemini)
                  </button>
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

        {/* Organized Results Workspace */}
        {(dossier || proposal) && (
          <section ref={resultsRef} className="space-y-5 pt-2">
            {/* Segmented Tab Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
              <div
                role="tablist"
                aria-label="Visualização dos resultados"
                className="flex w-full gap-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70 p-1 sm:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'report'}
                  disabled={!proposal}
                  onClick={() => setActiveTab('report')}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'report'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:text-white disabled:opacity-40'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                  Relatório Arquitetônico
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'prompt'}
                  disabled={!proposal}
                  onClick={() => setActiveTab('prompt')}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'prompt'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:text-white disabled:opacity-40'
                  }`}
                >
                  <Terminal className="h-4 w-4" />
                  Prompt Final
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'dossier'}
                  disabled={!dossier}
                  onClick={() => setActiveTab('dossier')}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'dossier'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:text-white disabled:opacity-40'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  Dossiê da Pesquisa (Sem IA)
                </button>
              </div>

              {proposal && (
                <p className="text-xs text-slate-400">
                  O VIRA SCANNER 3D entrega o projeto e o prompt; a construção ocorre externamente.
                </p>
              )}
            </div>

            {activeTab === 'report' && proposal && (
              <ArchitecturalReportView
                proposal={proposal}
                dossier={dossier}
                onGoToPrompt={() => setActiveTab('prompt')}
              />
            )}

            {activeTab === 'prompt' && proposal && (
              <FinalPromptView
                promptText={proposal.finalConstructionPrompt}
                businessName={dossier?.moduleA.businessName || proposal.appConcept.appNameSuggestion}
              />
            )}

            {activeTab === 'dossier' && dossier && (
              <DossierView
                dossier={dossier}
                onSupplementSubmit={handleSupplementSubmit}
                isSupplementing={isSupplementing}
              />
            )}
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
