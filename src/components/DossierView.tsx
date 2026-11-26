import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { ConsolidatedDossier, ProvenanceItem } from '../types/scanner';

interface DossierViewProps {
  dossier: ConsolidatedDossier;
  onSupplementSubmit: (additionalUrls: string[], manualNotes: string) => Promise<void>;
  isSupplementing: boolean;
}

function PhotoPreview({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-center">
        <ImageIcon className="h-5 w-5 text-slate-500" />
        <span className="mt-1.5 text-[11px] text-slate-400">Imagem protegida pela origem</span>
      </div>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block aspect-[4/3] overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
    >
      <img
        src={url}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
    </a>
  );
}

function ProvenanceFieldCard({
  title,
  items,
  isUrl = false,
  emptyLabel = 'INFORMAÇÃO NÃO ENCONTRADA',
}: {
  title: string;
  items: ProvenanceItem[];
  isUrl?: boolean;
  emptyLabel?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-white">{title}</h4>
        <span
          className={`text-xs font-medium ${
            items.length > 0 ? 'text-emerald-400' : 'text-slate-500'
          }`}
        >
          {items.length > 0 ? 'Confirmado' : 'Não encontrado'}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 font-mono text-[11px] text-slate-500">{emptyLabel}</p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {items.slice(0, 6).map((item, idx) => (
            <li key={`${item.value}-${idx}`} className="text-sm text-slate-200">
              {isUrl && /^https?:\/\//i.test(item.value) ? (
                <a
                  href={item.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1.5 text-cyan-300 hover:underline"
                >
                  <span className="truncate">{item.value}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              ) : (
                <p className="break-words leading-relaxed">{item.value}</p>
              )}
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span>Origem:</span>
                {item.sources.slice(0, 2).map((src, sIdx) => (
                  <span key={src}>
                    {sIdx > 0 && ' · '}
                    {/^https?:\/\//i.test(src) ? (
                      <a
                        href={src}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-slate-700 hover:text-cyan-300"
                      >
                        {(() => {
                          try {
                            return new URL(src).hostname;
                          } catch {
                            return src;
                          }
                        })()}
                      </a>
                    ) : (
                      <span>{src}</span>
                    )}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type SourceFilterTab = 'CONFIRMADO' | 'PROVAVEL' | 'DESCARTADO' | 'ALL';

export function DossierView({
  dossier,
  onSupplementSubmit,
  isSupplementing,
}: DossierViewProps) {
  const [extraUrlInput, setExtraUrlInput] = useState('');
  const [manualNotes, setManualNotes] = useState(dossier.userSupplements?.manualNotes || '');
  const [showSupplementForm, setShowSupplementForm] = useState(
    dossier.blockedSources.length > 0 || dossier.missingFields.length > 5
  );

  const { company, confirmedFields, missingFields, divergences, sources, blockedSources } =
    dossier;

  const confirmedSources = sources.filter((s) => s.relevance === 'CONFIRMADO');
  const probableSources = sources.filter((s) => s.relevance === 'PROVAVEL');
  const discardedSources = sources.filter(
    (s) => s.relevance === 'DESCARTADO' || s.relevance === 'NAO_RELACIONADO'
  );

  const [sourceFilter, setSourceFilter] = useState<SourceFilterTab>(() => {
    if (confirmedSources.length > 0) return 'CONFIRMADO';
    if (probableSources.length > 0) return 'PROVAVEL';
    return 'ALL';
  });

  const filteredSources =
    sourceFilter === 'CONFIRMADO'
      ? confirmedSources
      : sourceFilter === 'PROVAVEL'
      ? probableSources
      : sourceFilter === 'DESCARTADO'
      ? discardedSources
      : sources;

  const handleSupplement = async (e: React.FormEvent) => {
    e.preventDefault();
    const urls = extraUrlInput
      .split(/[\n,;]+/)
      .map((u) => u.trim())
      .filter(Boolean);
    await onSupplementSubmit(urls, manualNotes);
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Bar */}
      <div className="vira-card-3d rounded-2xl border border-slate-800/80 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-medium text-cyan-300">
              Módulos A–D · Coleta Independente (Sem IA)
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">
              {company.nomeComercial[0]?.value || dossier.moduleA.businessName}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="tabular-nums">{confirmedFields.length} campos confirmados</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{missingFields.length} não encontrados</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {confirmedSources.length + probableSources.length} fonte(s) relevante(s)
              </span>
              {discardedSources.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-slate-500">
                    {discardedSources.length} descartada(s)
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSupplementForm((v) => !v)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-500/60 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 text-cyan-300" />
            {showSupplementForm ? 'Ocultar complementação' : 'Adicionar links ou dados manuais'}
          </button>
        </div>

        {/* Supplementary Public URLs / Manual Notes Fallback (Requirement 4) */}
        {showSupplementForm && (
          <form
            onSubmit={handleSupplement}
            className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-white">
                Complementar Fontes Bloqueadas ou Informações Ausentes
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Caso o site oficial ou rede social tenha bloqueado a leitura automática, cole links públicos alternativos (ex.: Linktree, cardápio online, site) ou informe detalhes confirmados pelo cliente.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="extra-urls"
                  className="block text-xs font-medium text-slate-300"
                >
                  Links públicos alternativos (um por linha)
                </label>
                <textarea
                  id="extra-urls"
                  rows={3}
                  value={extraUrlInput}
                  onChange={(e) => setExtraUrlInput(e.target.value)}
                  placeholder="https://site-oficial.com.br&#10;https://linktr.ee/empresa"
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-notes"
                  className="block text-xs font-medium text-slate-300"
                >
                  Informações confirmadas fornecidas por você
                </label>
                <textarea
                  id="manual-notes"
                  rows={3}
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Ex.: WhatsApp (11) 99999-0000, atende das 08h às 19h, foco em entregas na região..."
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSupplementing}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${isSupplementing ? 'animate-spin' : ''}`} />
                {isSupplementing
                  ? 'Reprocessando fontes e arquitetura...'
                  : 'Extrair Links e Atualizar Arquitetura'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Divergences & Blocked Sources Alerts */}
      {(divergences.length > 0 || blockedSources.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {divergences.length > 0 && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
              <div className="flex items-center gap-2 text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <h3 className="text-sm font-semibold">Divergências Identificadas</h3>
              </div>
              <ul className="mt-3 space-y-3">
                {divergences.map((div, idx) => (
                  <li key={idx} className="text-xs text-slate-300">
                    <p className="font-semibold text-amber-200">{div.field}</p>
                    <p className="mt-0.5 text-slate-400">{div.note}</p>
                    <ul className="mt-1.5 space-y-1 pl-2 border-l border-amber-500/30">
                      {div.values.map((v, vi) => (
                        <li key={vi} className="break-words">
                          <span className="text-slate-100">{v.value}</span>{' '}
                          <span className="text-slate-500">({v.source})</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {blockedSources.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="flex items-center gap-2 text-amber-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <h3 className="text-sm font-semibold">
                  Fontes com Restrição de Acesso ({blockedSources.length})
                </h3>
              </div>
              <ul className="mt-3 space-y-2">
                {blockedSources.slice(0, 6).map((blk, idx) => (
                  <li key={idx} className="text-xs text-slate-400">
                    <span className="font-medium text-slate-200 break-all">{blk.url}</span>
                    <span className="block text-slate-500">{blk.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 16 Investigated Fields Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <ProvenanceFieldCard title="Nome Comercial" items={company.nomeComercial} />
        <ProvenanceFieldCard title="Endereço" items={company.endereco} />
        <ProvenanceFieldCard title="Telefone" items={company.telefones} />
        <ProvenanceFieldCard title="WhatsApp" items={company.whatsapp} isUrl />
        <ProvenanceFieldCard
          title="Horários de Funcionamento"
          items={company.horariosFuncionamento}
        />
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-white">Localização & Coordenadas</h4>
            <span className="text-xs font-medium text-emerald-400">Confirmado</span>
          </div>
          <p className="mt-2 text-sm text-slate-200">
            {company.localizacao.texto || 'INFORMAÇÃO NÃO ENCONTRADA'}
          </p>
          {company.localizacao.coordinates && (
            <p className="mt-1 font-mono text-xs text-cyan-300 tabular-nums">
              {company.localizacao.coordinates.lat.toFixed(6)},{' '}
              {company.localizacao.coordinates.lng.toFixed(6)}
            </p>
          )}
          {/^https?:\/\//i.test(company.localizacao.mapsUrl) && (
            <a
              href={company.localizacao.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs text-cyan-300 hover:underline"
            >
              Abrir no Google Maps <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <ProvenanceFieldCard title="CNPJ" items={company.cnpj} />
        <ProvenanceFieldCard title="Produtos e Serviços" items={company.produtosEServicos} />
        <ProvenanceFieldCard
          title="Avaliações e Comentários"
          items={company.avaliacoesEComentarios}
        />
        <ProvenanceFieldCard
          title="Diferenciais Comerciais"
          items={company.diferenciaisComerciais}
        />
        <ProvenanceFieldCard title="Instagram" items={company.instagram} isUrl />
        <ProvenanceFieldCard title="Facebook" items={company.facebook} isUrl />
        <ProvenanceFieldCard title="Site Oficial" items={company.siteOficial} isUrl />
        <ProvenanceFieldCard title="Outras Páginas Relacionadas" items={company.outrasPaginas} />
        <ProvenanceFieldCard
          title="Posicionamento Comercial"
          items={company.posicionamentoComercial}
        />
      </div>

      {/* CNPJ Registry Details if resolved via BrasilAPI */}
      {company.cnpjOficial && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <h3 className="text-sm font-semibold">
                Dados Oficiais de Cadastro CNPJ (BrasilAPI Pública)
              </h3>
            </div>
            <span className="font-mono text-xs text-emerald-300 tabular-nums">
              {company.cnpjOficial.cnpj}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="text-slate-400">Razão Social</span>
              <p className="mt-0.5 font-medium text-slate-100">
                {company.cnpjOficial.razaoSocial || '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Situação Cadastral</span>
              <p className="mt-0.5 font-medium text-slate-100">
                {company.cnpjOficial.situacaoCadastral || '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Atividade Principal (CNAE)</span>
              <p className="mt-0.5 font-medium text-slate-100">
                {company.cnpjOficial.atividadePrincipal || '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Data de Abertura</span>
              <p className="mt-0.5 font-mono font-medium text-slate-100 tabular-nums">
                {company.cnpjOficial.abertura || '—'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Visual Identity Clues & Public Photos */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-white">
            Pistas de Identidade Visual Extraídas
          </h3>
          {company.identidadeVisualClues.coresDetectadas.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-3">
              {company.identidadeVisualClues.coresDetectadas.map((hex) => (
                <div key={hex} className="flex items-center gap-2">
                  <span
                    className="h-6 w-6 rounded-md border border-slate-700"
                    style={{ backgroundColor: hex }}
                  />
                  <span className="font-mono text-xs text-slate-300">{hex}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 font-mono text-[11px] text-slate-500">
              INFORMAÇÃO NÃO ENCONTRADA — nenhuma cor CSS oficial detectada.
            </p>
          )}
          {company.identidadeVisualClues.observacoes.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-slate-400">
              {company.identidadeVisualClues.observacoes.map((obs, idx) => (
                <li key={idx} className="break-all">
                  {obs}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <h4 className="text-xs font-semibold text-slate-300">
              Campos não encontrados ({missingFields.length})
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {missingFields.length > 0
                ? missingFields.join(' · ')
                : 'Todos os 16 itens investigados tiveram ao menos um indício confirmado.'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5 lg:col-span-7">
          <h3 className="text-sm font-semibold text-white">
            Fotografias Públicas Coletadas ({company.fotografiasPublicas.length})
          </h3>
          {company.fotografiasPublicas.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {company.fotografiasPublicas.slice(0, 6).map((photo, idx) => (
                <PhotoPreview
                  key={photo.value}
                  url={photo.value}
                  alt={`Fotografia pública ${idx + 1} da empresa`}
                />
              ))}
            </div>
          ) : (
            <p className="mt-2 font-mono text-[11px] text-slate-500">
              INFORMAÇÃO NÃO ENCONTRADA — nenhuma fotografia confirmada nas fontes oficiais.
            </p>
          )}
        </div>
      </div>

      {/* Full Sources Table with Relevance Separation */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Registro Completo de Fontes Pesquisadas ({sources.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Fontes confirmadas e descartadas são mantidas separadas; somente fontes CONFIRMADAS preenchem o dossiê.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar fontes por relevância">
            {(
              [
                { key: 'CONFIRMADO', label: `Confirmadas (${confirmedSources.length})` },
                { key: 'PROVAVEL', label: `Prováveis (${probableSources.length})` },
                { key: 'DESCARTADO', label: `Descartadas (${discardedSources.length})` },
                { key: 'ALL', label: `Todas (${sources.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSourceFilter(tab.key)}
                className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sourceFilter === tab.key
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-medium">Fonte / Link Real</th>
                <th className="py-2 pr-3 font-medium">Conteúdo Encontrado</th>
                <th className="py-2 pr-3 font-medium">Relação com a Empresa</th>
                <th className="py-2 pr-3 font-medium">Informações Extraídas</th>
                <th className="py-2 font-medium text-right">Validação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredSources.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                    Nenhuma fonte classificada nesta categoria para esta pesquisa.
                  </td>
                </tr>
              ) : (
                filteredSources.map((src) => {
                  const safeHref = /^https?:\/\//i.test(src.url);
                  return (
                    <tr key={src.id} className="align-top hover:bg-slate-800/30">
                      <td className="py-3 pr-3 max-w-[240px]">
                        <span className="block font-mono text-[11px] text-slate-500">
                          {src.engine}
                        </span>
                        {safeHref ? (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex max-w-full items-center gap-1 font-medium text-cyan-300 hover:underline"
                          >
                            <span className="truncate">{src.title || src.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="mt-0.5 block truncate font-medium text-slate-200">
                            {src.title || src.url}
                          </span>
                        )}
                        <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                          {src.url}
                        </span>
                      </td>
                      <td className="py-3 pr-3 max-w-[220px] text-slate-300">
                        <p className="line-clamp-3 leading-relaxed">
                          {src.snippet || src.reason || '—'}
                        </p>
                      </td>
                      <td className="py-3 pr-3 max-w-[200px]">
                        <span
                          className={`block font-mono text-[11px] font-semibold ${
                            src.relevance === 'CONFIRMADO'
                              ? 'text-emerald-400'
                              : src.relevance === 'PROVAVEL'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                          }`}
                        >
                          {src.relevance} ({src.relevanceScore})
                        </span>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                          {src.relevanceReason}
                        </p>
                      </td>
                      <td className="py-3 pr-3 max-w-[200px] text-[11px] text-slate-300">
                        {src.extractedSummary && src.extractedSummary.length > 0 ? (
                          <ul className="space-y-0.5">
                            {src.extractedSummary.slice(0, 4).map((item, i) => (
                              <li key={i} className="truncate text-cyan-200/90">
                                {item}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <span
                          className={`font-medium ${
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
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
