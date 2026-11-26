import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  EngineProgress,
  EngineStatus,
  PipelineStage,
  SourceRecord,
} from '../types/scanner';

interface PipelineTrackerProps {
  stage: PipelineStage;
  engines: EngineProgress[];
  sources: SourceRecord[];
  queriesExecuted?: string[];
  statusMessage: string;
}

const MODULES = [
  { id: 'module_a', code: 'Módulo A', name: 'Identificação', aiTag: 'Sem IA' },
  { id: 'module_b', code: 'Módulo B', name: 'Mecanismos de Busca', aiTag: 'Sem IA' },
  { id: 'module_c', code: 'Módulo C', name: 'Extração Pública', aiTag: 'Sem IA' },
  { id: 'module_d', code: 'Módulo D', name: 'Organização', aiTag: 'Sem IA' },
  { id: 'module_e', code: 'Módulo E', name: 'Arquiteto Gemini', aiTag: 'Somente Final' },
] as const;

const STAGE_ORDER: Record<PipelineStage, number> = {
  idle: 0,
  module_a: 1,
  module_b: 2,
  module_c: 3,
  module_d: 4,
  module_e: 5,
  module_e_error: 5,
  completed: 6,
  error: 0,
};

function renderStatusMeta(status: EngineStatus) {
  switch (status) {
    case 'success':
      return {
        label: 'Concluído',
        colorClass: 'text-emerald-400',
        Icon: CheckCircle2,
      };
    case 'partial':
      return {
        label: 'Parcial',
        colorClass: 'text-amber-300',
        Icon: AlertTriangle,
      };
    case 'blocked':
      return {
        label: 'Bloqueado',
        colorClass: 'text-amber-400',
        Icon: ShieldAlert,
      };
    case 'error':
      return {
        label: 'Indisponível',
        colorClass: 'text-rose-400',
        Icon: XCircle,
      };
    case 'running':
      return {
        label: 'Executando',
        colorClass: 'text-cyan-300',
        Icon: Loader2,
      };
    case 'skipped':
      return {
        label: 'Sem dados',
        colorClass: 'text-slate-400',
        Icon: Clock,
      };
    default:
      return {
        label: 'Aguardando',
        colorClass: 'text-slate-500',
        Icon: Clock,
      };
  }
}

export function PipelineTracker({
  stage,
  engines,
  sources,
  queriesExecuted = [],
  statusMessage,
}: PipelineTrackerProps) {
  const currentIdx = STAGE_ORDER[stage];

  const relevantSources = sources.filter(
    (s) => s.relevance === 'CONFIRMADO' || s.relevance === 'PROVAVEL'
  );
  const discardedCount = sources.length - relevantSources.length;

  return (
    <section
      aria-label="Acompanhamento dos módulos e fontes"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      {/* Left: 5-Module Architecture Flow */}
      <div className="vira-card-3d rounded-2xl border border-slate-800/80 p-5 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-white">
            Arquitetura em 5 Módulos
          </h3>
          <span className="text-xs text-slate-400">Separação Pesquisa / IA</span>
        </div>

        <ol className="mt-4 space-y-3">
          {MODULES.map((mod, idx) => {
            const stepNum = idx + 1;
            const isModuleEFailed = stage === 'module_e_error' && mod.id === 'module_e';
            const isDone =
              !isModuleEFailed && (currentIdx > stepNum || stage === 'completed');
            const isActive = !isModuleEFailed && currentIdx === stepNum;

            return (
              <li
                key={mod.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                  isModuleEFailed
                    ? 'border-rose-500/50 bg-rose-500/10'
                    : isActive
                    ? 'border-cyan-500/60 bg-cyan-500/10'
                    : isDone
                    ? 'border-emerald-500/30 bg-emerald-500/5'
                    : 'border-slate-800/80 bg-slate-900/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-medium text-cyan-300 tabular-nums">
                      0{stepNum}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-100">
                      {mod.code} · {mod.name}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{mod.aiTag}</p>
                </div>

                <div className="shrink-0">
                  {isModuleEFailed ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300">
                      <XCircle className="h-4 w-4" />
                      Falha IA
                    </span>
                  ) : isDone ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      OK
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Ativo
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">Na fila</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {statusMessage && (
          <p className="mt-4 border-t border-slate-800/80 pt-3 text-xs leading-relaxed text-slate-300">
            {statusMessage}
          </p>
        )}

        {queriesExecuted.length > 0 && (
          <div className="mt-3 border-t border-slate-800/80 pt-3">
            <p className="text-[11px] font-medium text-slate-400">
              Consultas específicas executadas ({queriesExecuted.length}):
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-cyan-300/90">
              {queriesExecuted.join(' · ')}
            </p>
          </div>
        )}
      </div>

      {/* Right: Independent Search Engines & Live Discovered Sources */}
      <div className="vira-card-3d rounded-2xl border border-slate-800/80 p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-white">
            Painel de Fontes e Mecanismos Independentes
          </h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {relevantSources.length} relevante(s)
            {discardedCount > 0 ? ` · ${discardedCount} descartada(s)` : ''}
          </span>
        </div>

        {/* Engine Status Grid */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {engines.map((eng) => {
            const meta = renderStatusMeta(eng.status);
            const StatusIcon = meta.Icon;
            return (
              <div
                key={eng.engine}
                className="flex flex-col justify-between rounded-xl border border-slate-800/80 bg-slate-900/55 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-100">
                    {eng.label}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${meta.colorClass}`}
                  >
                    <StatusIcon
                      className={`h-3.5 w-3.5 ${
                        eng.status === 'running' ? 'animate-spin' : ''
                      }`}
                    />
                    {meta.label}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{eng.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Live Discovered Links Preview (ONLY Confirmado / Provável — never mixed with discarded) */}
        {relevantSources.length > 0 && (
          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-medium text-slate-300">
                Fontes relevantes validadas nesta análise
              </h4>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Mostrando {Math.min(relevantSources.length, 5)} de {relevantSources.length}
              </span>
            </div>
            <ul className="mt-2.5 space-y-2.5">
              {relevantSources.slice(0, 5).map((src) => {
                const safeHref = /^https?:\/\//i.test(src.url);
                return (
                  <li
                    key={src.id}
                    className="rounded-xl border border-slate-800/70 bg-slate-950/60 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {safeHref ? (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full items-center gap-1.5 font-medium text-cyan-300 hover:underline"
                          >
                            <span className="truncate">{src.title || src.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="block truncate font-medium text-slate-200">
                            {src.title || src.url}
                          </span>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{src.engine.replace('_', ' ')}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              src.relevance === 'CONFIRMADO'
                                ? 'font-medium text-emerald-400'
                                : 'font-medium text-amber-300'
                            }
                          >
                            {src.relevance}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[260px]">{src.url}</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-medium ${
                          src.status === 'accessible'
                            ? 'text-emerald-400'
                            : src.status === 'blocked'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {src.status === 'accessible'
                          ? 'Acessível'
                          : src.status === 'blocked'
                          ? 'Bloqueado'
                          : 'Erro'}
                      </span>
                    </div>

                    {src.snippet && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                        {src.snippet}
                      </p>
                    )}

                    <p className="mt-1 text-[11px] text-slate-400">
                      Relação: {src.relevanceReason}
                    </p>

                    {src.extractedSummary && src.extractedSummary.length > 0 && (
                      <p className="mt-1 text-[11px] text-cyan-300/90">
                        Extraído: {src.extractedSummary.join(' · ')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {relevantSources.length === 0 && discardedCount > 0 && (
          <div className="mt-5 border-t border-slate-800/80 pt-4 text-xs text-amber-300">
            Nenhum resultado externo passou no filtro de relevância ({discardedCount} resultado(s) sem relação direta com a empresa foram descartados).
          </div>
        )}
      </div>
    </section>
  );
}
