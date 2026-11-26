import { useMemo, useState } from 'react';
import {
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Layers,
  Sparkles,
  Type,
} from 'lucide-react';
import {
  ArchitecturalProposal,
  ConsolidatedDossier,
  ProvenanceItem,
  ScreenSpec,
} from '../types/scanner';
import {
  buildMissingFieldsChecklist,
  extractDossierDerivedDetails,
  extractSentencesAndBullets,
  findReportSection,
  formatChapterText,
  formatFullReportText,
  getHostnameLabel,
  InfoStatus,
  isSafeHttpUrl,
  REPORT_CHAPTERS,
  routePointsToCategories,
  structureProseBlocks,
} from '../utils/reportFormatter';
import {
  ChapterAccordion,
  CopyLinkButton,
  copyTextWithFallback,
  MissingStatusIndicator,
  ReportPhotoTile,
  SafeExternalLink,
  StatusIndicator,
  StructuredProseList,
  SubCategoryBlock,
} from './report/ReportPrimitives';

interface ArchitecturalReportViewProps {
  proposal: ArchitecturalProposal;
  dossier?: ConsolidatedDossier | null;
  onGoToPrompt: () => void;
}

function ProvenanceValueList({
  items,
  isUrl = false,
  emptyText = 'Informação não encontrada nas fontes consultadas.',
}: {
  items: ProvenanceItem[];
  isUrl?: boolean;
  emptyText?: string;
}) {
  if (!items || items.length === 0) {
    return <p className="text-xs text-slate-400">{emptyText}</p>;
  }

  return (
    <ul className="space-y-2.5">
      {items.map((item, idx) => (
        <li
          key={`${item.value}-${idx}`}
          className="flex flex-col gap-1 border-b border-slate-800/60 pb-2 last:border-b-0 last:pb-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isUrl && isSafeHttpUrl(item.value) ? (
              <SafeExternalLink url={item.value} className="text-sm font-medium" />
            ) : (
              <span className="text-sm text-slate-100 break-words">{item.value}</span>
            )}
            {isUrl && isSafeHttpUrl(item.value) && (
              <CopyLinkButton url={item.value} compact />
            )}
          </div>
          {item.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>Fonte:</span>
              {item.sources.slice(0, 3).map((src, sIdx) => (
                <span key={`${src}-${sIdx}`}>
                  {sIdx > 0 && ' · '}
                  {isSafeHttpUrl(src) ? (
                    <a
                      href={src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-slate-700 hover:text-cyan-300"
                    >
                      {getHostnameLabel(src)}
                    </a>
                  ) : (
                    <span>{src}</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function SectionAiSynthesis({
  proposal,
  sectionNumber,
  confirmedTitle = 'Fatos Confirmados nas Fontes',
  proposedTitle = 'Análise e Diretrizes da Inteligência Artificial',
}: {
  proposal: ArchitecturalProposal;
  sectionNumber: number;
  confirmedTitle?: string;
  proposedTitle?: string;
}) {
  const sec = findReportSection(proposal, sectionNumber);
  if (!sec) return null;

  const proseItems = structureProseBlocks(sec.proposedArchitecture);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {sec.confirmedFacts.length > 0 && (
        <div className="lg:col-span-5">
          <SubCategoryBlock title={confirmedTitle} status="CONFIRMADO">
            <ul className="space-y-2">
              {sec.confirmedFacts.map((fact, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs leading-relaxed text-slate-200"
                >
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </SubCategoryBlock>
        </div>
      )}

      <div className={sec.confirmedFacts.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}>
        <SubCategoryBlock title={proposedTitle} status="PROPOSTA">
          <StructuredProseList items={proseItems} />
          {sec.highlights.length > 0 && (
            <div className="mt-4 border-t border-slate-800/80 pt-3">
              <p className="text-[11px] font-semibold text-slate-400">Pontos-chave</p>
              <ul className="mt-1.5 space-y-1">
                {sec.highlights.map((h, idx) => (
                  <li key={idx} className="text-xs text-cyan-200/90">
                    — {h}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SubCategoryBlock>
      </div>
    </div>
  );
}

function ScreenSubChapterCard({
  screen,
  index,
  allScreens,
}: {
  screen: ScreenSpec;
  index: number;
  allScreens: ScreenSpec[];
}) {
  const otherRoutes = allScreens
    .filter((_, i) => i !== index)
    .map((s) => `${s.name} (${s.route})`);

  return (
    <section className="rounded-xl border border-slate-800/85 bg-slate-900/55 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-mono font-semibold text-cyan-300 tabular-nums">
              10.{index + 1}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300">{screen.route}</span>
          </div>
          <h4 className="mt-1 font-display text-base font-bold text-white">
            {screen.name}
          </h4>
        </div>
        <StatusIndicator status="PROPOSTA" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Identificação & Objetivo */}
        <div className="space-y-2.5">
          <div>
            <p className="text-[11px] font-semibold text-slate-400">Nome & Rota</p>
            <p className="mt-0.5 text-xs text-slate-100">
              {screen.name}{' '}
              <span className="font-mono text-cyan-300">({screen.route})</span>
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-400">Objetivo</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              {screen.objective}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-400">Navegação</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              Rota dedicada <span className="font-mono text-slate-200">{screen.route}</span> com transição direta para{' '}
              {otherRoutes.slice(0, 3).join(', ') || 'menu principal'}.
            </p>
          </div>
        </div>

        {/* Elementos Visuais & Componentes */}
        <div className="space-y-2.5">
          <div>
            <p className="text-[11px] font-semibold text-slate-400">
              Elementos Visuais e Componentes
            </p>
            <ul className="mt-1 space-y-1.5 text-xs text-slate-300">
              {screen.mainElements.map((el, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-400" />
                  <span>{el}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Botões, Funcionalidades, Interações & Animações */}
        <div className="space-y-2.5">
          <div>
            <p className="text-[11px] font-semibold text-slate-400">
              Botões, Funcionalidades e Interações
            </p>
            <ul className="mt-1 space-y-1.5 text-xs text-cyan-200/90">
              {screen.buttonsAndActions.map((btn, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-cyan-400">→</span>
                  <span>{btn}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t border-slate-800/80 pt-2">
            <p className="text-[11px] font-semibold text-slate-400">
              Animações e Efeitos 3D
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              {screen.effects3DAndMotion}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ArchitecturalReportView({
  proposal,
  dossier,
  onGoToPrompt,
}: ArchitecturalReportViewProps) {
  const [expandedChapters, setExpandedChapters] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    for (const ch of REPORT_CHAPTERS) {
      init[ch.number] = true;
    }
    return init;
  });

  const [copiedFull, setCopiedFull] = useState(false);
  const [copiedChapter, setCopiedChapter] = useState<number | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const derived = useMemo(() => extractDossierDerivedDetails(dossier), [dossier]);
  const missingChecklist = useMemo(
    () => buildMissingFieldsChecklist(dossier, proposal),
    [dossier, proposal]
  );

  const companyName =
    dossier?.company.nomeComercial[0]?.value ||
    dossier?.moduleA.businessName ||
    proposal.appConcept.appNameSuggestion;

  const toggleChapter = (num: number) => {
    setExpandedChapters((prev) => ({ ...prev, [num]: !prev[num] }));
  };

  const expandAll = () => {
    const next: Record<number, boolean> = {};
    for (const ch of REPORT_CHAPTERS) next[ch.number] = true;
    setExpandedChapters(next);
  };

  const collapseAll = () => {
    const next: Record<number, boolean> = {};
    for (const ch of REPORT_CHAPTERS) next[ch.number] = false;
    setExpandedChapters(next);
  };

  const jumpToChapter = (num: number, anchorId: string) => {
    setExpandedChapters((prev) => ({ ...prev, [num]: true }));
    setTimeout(() => {
      document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleCopyFullReport = async () => {
    const text = formatFullReportText(proposal, dossier);
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedFull(true);
      setTimeout(() => setCopiedFull(false), 2500);
    }
  };

  const handleCopySection = async (chapterNumber: number) => {
    const text = formatChapterText(chapterNumber, proposal, dossier);
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedChapter(chapterNumber);
      setTimeout(() => setCopiedChapter(null), 2000);
    }
  };

  const handleCopyHex = async (hex: string) => {
    const ok = await copyTextWithFallback(hex);
    if (ok) {
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(null), 1600);
    }
  };

  // Pre-compute Chapter 5 source buckets
  const validSources = useMemo(
    () =>
      (dossier?.sources || []).filter(
        (s) => s.relevance === 'CONFIRMADO' || s.relevance === 'PROVAVEL'
      ),
    [dossier]
  );
  const discardedSources = useMemo(
    () =>
      (dossier?.sources || []).filter(
        (s) => s.relevance === 'DESCARTADO' || s.relevance === 'NAO_RELACIONADO'
      ),
    [dossier]
  );

  // Pre-compute Chapter 8, 9, 11, 12, 13, 14, 15 section content
  const sec3 = findReportSection(proposal, 3);
  const sec7 = findReportSection(proposal, 7);
  const sec8 = findReportSection(proposal, 8);
  const sec9 = findReportSection(proposal, 9);
  const sec10 = findReportSection(proposal, 10);
  const sec11 = findReportSection(proposal, 11);
  const sec12 = findReportSection(proposal, 12);
  const sec13 = findReportSection(proposal, 13);
  const sec14 = findReportSection(proposal, 14);
  const sec15 = findReportSection(proposal, 15);

  // Chapter 13 UX & Design Categorization
  const uxPoints = useMemo(
    () =>
      extractSentencesAndBullets([
        sec12?.proposedArchitecture,
        sec14?.proposedArchitecture,
        ...(sec12?.highlights || []),
        ...(sec14?.highlights || []),
      ]),
    [sec12, sec14]
  );

  const uxCategories = useMemo(
    () =>
      routePointsToCategories(uxPoints, [
        { key: 'navegacao', keywords: /navega[cç][aã]o|menu|rota|fluxo|tab|barra/i },
        { key: 'responsividade', keywords: /responsiv|desktop|tablet|grid|viewport|breakpoint/i },
        { key: 'acessibilidade', keywords: /acessibil|contraste|wcag|leitor|teclado|foco|aria/i },
        { key: 'microinteracoes', keywords: /microintera|hover|feedback|toque|clique|estado/i },
        { key: 'animacoes', keywords: /anima[cç]|transi[cç]|3d|profundidade|sombra|parallax|movimento/i },
        { key: 'mobile', keywords: /mobile|celular|polegar|touch|toque|smartphone/i },
        { key: 'arte', keywords: /dire[cç][aã]o de arte|est[eé]tica|visual|ilumina|textura|glass|premium/i },
      ]),
    [uxPoints]
  );

  // Chapter 14 Technical Architecture Categorization
  const techPoints = useMemo(
    () =>
      extractSentencesAndBullets([
        sec15?.proposedArchitecture,
        ...(sec15?.highlights || []),
      ]),
    [sec15]
  );

  const techCategories = useMemo(
    () =>
      routePointsToCategories(techPoints, [
        { key: 'tecnologias', keywords: /react|typescript|tailwind|vite|next|stack|biblioteca|lucide|motion/i },
        { key: 'arquivos', keywords: /estrutura|pasta|diret[oó]rio|arquivo|m[oó]dulo|organiza/i },
        { key: 'componentes', keywords: /componente|reutiliz|card|modal|formul[aá]rio|ui/i },
        { key: 'dados', keywords: /dados|estado|schema|interface|json|cat[aá]logo|modelo/i },
        { key: 'persistencia', keywords: /persist|localstorage|banco|cache|sess[aã]o|armazen/i },
        { key: 'configuracoes', keywords: /config|vari[aá]vel|env|build|deploy|seo|meta/i },
        { key: 'seguranca', keywords: /seguran[cç]|valida|sanitiz|https|prote|privacidade|lgpd/i },
      ]),
    [techPoints]
  );

  const allExpanded = REPORT_CHAPTERS.every((c) => expandedChapters[c.number]);

  return (
    <div className="space-y-6">
      {/* Executive Document Header */}
      <header className="vira-card-3d rounded-2xl border border-slate-800/85 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300">
              <span>Dossiê Arquitetônico Executivo</span>
              <span aria-hidden="true">·</span>
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>{proposal.appConcept.commercialSegment}</span>
            </div>

            <h2
              className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              {proposal.appConcept.appNameSuggestion}
            </h2>
            <p className="mt-1 text-sm font-medium text-cyan-200">
              {proposal.appConcept.tagline}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>15 capítulos estruturados</span>
              <span aria-hidden="true">·</span>
              <span>{proposal.screensArchitecture.length} telas especificadas</span>
              <span aria-hidden="true">·</span>
              <span>{proposal.visualIdentity.palette.length} cores HEX</span>
              <span aria-hidden="true">·</span>
              <span>
                Gerado em {new Date(proposal.providerInfo.generatedAt).toLocaleString('pt-BR')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyFullReport}
              className="vira-button-3d inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-transform hover:brightness-105 whitespace-nowrap shrink-0"
            >
              {copiedFull ? (
                <>
                  <Check className="h-4 w-4" />
                  RELATÓRIO COPIADO!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  COPIAR RELATÓRIO COMPLETO
                </>
              )}
            </button>

            <button
              type="button"
              onClick={allExpanded ? collapseAll : expandAll}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="h-4 w-4 text-slate-400" />
                  Recolher Capítulos
                </>
              ) : (
                <>
                  <ChevronsUpDown className="h-4 w-4 text-cyan-300" />
                  Expandir Capítulos
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onGoToPrompt}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-cyan-300 transition-colors hover:border-cyan-500/50 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              Ir para Prompt Final
            </button>
          </div>
        </div>

        {/* Status Legend */}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/80 pt-4 text-xs text-slate-400">
          <span className="font-medium text-slate-300">Classificação das informações:</span>
          <span className="inline-flex items-center gap-1.5">
            <StatusIndicator status="CONFIRMADO" />
            <span>Comprovado nas fontes</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <StatusIndicator status="PROVAVEL" />
            <span>Indício parcial</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <StatusIndicator status="PROPOSTA" />
            <span>Sugestão da IA</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <StatusIndicator status="PENDENTE" />
            <span>Aguardando validação</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <StatusIndicator status="NAO_ENCONTRADO" />
            <span>Ausente nas fontes</span>
          </span>
        </div>

        {/* Interactive Chapter Index */}
        <nav
          aria-label="Índice dos 15 capítulos do relatório"
          className="mt-4 border-t border-slate-800/80 pt-4"
        >
          <p className="text-xs font-medium text-slate-400">
            Navegação rápida pelos 15 capítulos
          </p>
          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {REPORT_CHAPTERS.map((ch) => (
              <button
                key={ch.number}
                type="button"
                onClick={() => jumpToChapter(ch.number, ch.anchorId)}
                className="flex items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-left text-xs text-slate-300 transition-colors hover:border-cyan-500/50 hover:text-white"
              >
                <span className="font-mono text-[11px] font-semibold text-cyan-300 tabular-nums shrink-0">
                  {ch.code}
                </span>
                <span className="truncate">{ch.shortTitle}</span>
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* ===================================================================== */}
      {/* CAPÍTULO 01 — IDENTIFICAÇÃO DA EMPRESA                                */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[0]}
        isExpanded={expandedChapters[1]}
        onToggle={() => toggleChapter(1)}
        onCopySection={() => handleCopySection(1)}
        copied={copiedChapter === 1}
        summaryHint={companyName}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SubCategoryBlock
            title="Nome Comercial"
            status={dossier?.company.nomeComercial.length ? 'CONFIRMADO' : 'PROVAVEL'}
          >
            {dossier?.company.nomeComercial.length ? (
              <ProvenanceValueList items={dossier.company.nomeComercial} />
            ) : (
              <p className="text-sm text-slate-200">{companyName}</p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Razão Social"
            status={dossier?.company.cnpjOficial?.razaoSocial ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            {dossier?.company.cnpjOficial?.razaoSocial ? (
              <div className="space-y-1">
                <p className="text-sm font-medium text-white">
                  {dossier.company.cnpjOficial.razaoSocial}
                </p>
                <p className="text-xs text-slate-400">
                  Nome fantasia cadastrado: {dossier.company.cnpjOficial.nomeFantasia || '—'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Não encontrada (dependente de consulta cadastral via CNPJ).
              </p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Segmento de Atuação"
            status={
              dossier?.company.cnpjOficial?.atividadePrincipal || dossier?.moduleA.categoryHint
                ? 'CONFIRMADO'
                : 'PROPOSTA'
            }
          >
            <div className="space-y-2 text-sm">
              {dossier?.company.cnpjOficial?.atividadePrincipal && (
                <div>
                  <span className="text-xs text-slate-400">Atividade Principal (CNAE): </span>
                  <span className="text-slate-100">
                    {dossier.company.cnpjOficial.atividadePrincipal}
                  </span>
                </div>
              )}
              {dossier?.moduleA.categoryHint && (
                <div>
                  <span className="text-xs text-slate-400">Categoria Google Maps: </span>
                  <span className="text-slate-100">{dossier.moduleA.categoryHint}</span>
                </div>
              )}
              <div>
                <span className="text-xs text-slate-400">Enquadramento arquitetônico: </span>
                <span className="text-cyan-200">{proposal.appConcept.commercialSegment}</span>
              </div>
            </div>
          </SubCategoryBlock>

          <SubCategoryBlock
            title="CNPJ e Registro Cadastral"
            status={
              dossier?.company.cnpjOficial || dossier?.company.cnpj.length
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            {dossier?.company.cnpjOficial ? (
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-400">CNPJ</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-white tabular-nums">
                    {dossier.company.cnpjOficial.cnpj}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Situação Cadastral</dt>
                  <dd className="mt-0.5 font-medium text-emerald-300">
                    {dossier.company.cnpjOficial.situacaoCadastral || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Abertura</dt>
                  <dd className="mt-0.5 font-mono text-slate-200 tabular-nums">
                    {dossier.company.cnpjOficial.abertura || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Base Pública</dt>
                  <dd className="mt-0.5">
                    <SafeExternalLink
                      url={dossier.company.cnpjOficial.sourceUrl}
                      label="BrasilAPI"
                    />
                  </dd>
                </div>
              </dl>
            ) : dossier?.company.cnpj.length ? (
              <ProvenanceValueList items={dossier.company.cnpj} />
            ) : (
              <p className="text-xs text-slate-400">
                CNPJ não encontrado nas fontes públicas consultadas.
              </p>
            )}
          </SubCategoryBlock>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SubCategoryBlock
            title="Identificadores Encontrados"
            status={dossier?.moduleA ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            {dossier?.moduleA ? (
              <dl className="space-y-2.5 text-xs">
                <div>
                  <dt className="text-slate-400">Formato detectado na entrada</dt>
                  <dd className="mt-0.5 font-mono text-slate-200">
                    {dossier.moduleA.detectedFormat || 'Link Google Maps'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">URL Canônica</dt>
                  <dd className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                    <SafeExternalLink url={dossier.moduleA.canonicalUrl} />
                    {isSafeHttpUrl(dossier.moduleA.canonicalUrl) && (
                      <CopyLinkButton url={dossier.moduleA.canonicalUrl} compact />
                    )}
                  </dd>
                </div>
                {(dossier.moduleA.ratingHint || dossier.moduleA.reviewCountHint) && (
                  <div>
                    <dt className="text-slate-400">Reputação Google Maps</dt>
                    <dd className="mt-0.5 font-mono text-slate-200 tabular-nums">
                      Nota {dossier.moduleA.ratingHint || '—'} ·{' '}
                      {dossier.moduleA.reviewCountHint || '0'} avaliações
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-xs text-slate-400">Sem identificadores externos adicionais.</p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Origem da Identificação"
            status={dossier?.moduleA ? 'CONFIRMADO' : 'PROVAVEL'}
          >
            {dossier?.moduleA ? (
              <div className="space-y-2 text-xs text-slate-300">
                <p>{dossier.moduleA.mapsNote}</p>
                <p className="text-slate-400">
                  Entrada original:{' '}
                  <span className="font-mono text-slate-300 break-all">
                    {dossier.moduleA.inputUrl}
                  </span>
                </p>
                {dossier.moduleA.redirectChain && dossier.moduleA.redirectChain.length > 0 && (
                  <p className="text-slate-400">
                    Redirecionamentos resolvidos: {dossier.moduleA.redirectChain.length}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Identificado via dossiê consolidado.</p>
            )}
          </SubCategoryBlock>
        </div>

        <SectionAiSynthesis proposal={proposal} sectionNumber={1} />
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 02 — INFORMAÇÕES COMERCIAIS                                  */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[1]}
        isExpanded={expandedChapters[2]}
        onToggle={() => toggleChapter(2)}
        onCopySection={() => handleCopySection(2)}
        copied={copiedChapter === 2}
        summaryHint="Contato, endereço, horários e coordenadas"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SubCategoryBlock
            title="Endereço"
            status={
              dossier?.company.endereco.length || dossier?.moduleA.addressHint
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            {dossier?.company.endereco.length ? (
              <ProvenanceValueList items={dossier.company.endereco} />
            ) : dossier?.moduleA.addressHint ? (
              <p className="text-sm text-slate-200">{dossier.moduleA.addressHint}</p>
            ) : (
              <p className="text-xs text-slate-400">Endereço não encontrado nas fontes.</p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Telefone"
            status={
              dossier?.company.telefones.length || dossier?.company.cnpjOficial?.telefone
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            {dossier?.company.telefones.length ? (
              <ProvenanceValueList items={dossier.company.telefones} />
            ) : dossier?.company.cnpjOficial?.telefone ? (
              <p className="font-mono text-sm text-slate-200 tabular-nums">
                {dossier.company.cnpjOficial.telefone}
              </p>
            ) : (
              <p className="text-xs text-slate-400">Telefone não encontrado.</p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="WhatsApp"
            status={dossier?.company.whatsapp.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            <ProvenanceValueList
              items={dossier?.company.whatsapp || []}
              isUrl
              emptyText="Link oficial de WhatsApp não encontrado nas fontes."
            />
          </SubCategoryBlock>

          <SubCategoryBlock
            title="E-mail"
            status={derived.emails.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            {derived.emails.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {derived.emails.map((em) => (
                  <li key={em.value} className="space-y-0.5">
                    <p className="font-mono text-sm text-cyan-200 break-all">{em.value}</p>
                    <p className="text-[11px] text-slate-500">
                      Fonte: {getHostnameLabel(em.source)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">E-mail corporativo não encontrado.</p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Horários de Funcionamento"
            status={
              dossier?.company.horariosFuncionamento.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'
            }
          >
            <ProvenanceValueList
              items={dossier?.company.horariosFuncionamento || []}
              emptyText="Horários de atendimento não encontrados."
            />
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Localização e Coordenadas"
            status={
              dossier?.company.localizacao.coordinates ||
              dossier?.company.localizacao.texto
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            <div className="space-y-2 text-xs">
              <p className="text-sm text-slate-200">
                {dossier?.company.localizacao.texto ||
                  dossier?.moduleA.cityOrLocationHint ||
                  'Localização detalhada não informada.'}
              </p>
              {dossier?.company.localizacao.coordinates && (
                <p className="font-mono text-cyan-300 tabular-nums">
                  Lat {dossier.company.localizacao.coordinates.lat.toFixed(6)} · Lng{' '}
                  {dossier.company.localizacao.coordinates.lng.toFixed(6)}
                </p>
              )}
              {isSafeHttpUrl(dossier?.company.localizacao.mapsUrl) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <SafeExternalLink
                    url={dossier!.company.localizacao.mapsUrl}
                    label="Abrir no Google Maps"
                  />
                  <CopyLinkButton url={dossier!.company.localizacao.mapsUrl} compact />
                </div>
              )}
            </div>
          </SubCategoryBlock>
        </div>

        {dossier && dossier.divergences.length > 0 && (
          <SubCategoryBlock
            title="Divergências Detectadas entre Fontes"
            status="PENDENTE"
            subtitle="Estes valores divergiram entre mecanismos diferentes e requerem validação do responsável."
          >
            <ul className="space-y-3 text-xs">
              {dossier.divergences.map((div, idx) => (
                <li key={idx} className="border-b border-slate-800/70 pb-2.5 last:border-b-0 last:pb-0">
                  <p className="font-semibold text-amber-300">{div.field}</p>
                  <p className="mt-0.5 text-slate-400">{div.note}</p>
                  <ul className="mt-1.5 space-y-1 text-slate-200">
                    {div.values.map((v, vi) => (
                      <li key={vi}>
                        • {v.value}{' '}
                        <span className="text-slate-500">({v.source})</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </SubCategoryBlock>
        )}

        <SectionAiSynthesis proposal={proposal} sectionNumber={2} />
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 03 — PRODUTOS E SERVIÇOS                                     */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[2]}
        isExpanded={expandedChapters[3]}
        onToggle={() => toggleChapter(3)}
        onCopySection={() => handleCopySection(3)}
        copied={copiedChapter === 3}
        summaryHint="Oferta confirmada separada de sugestões da IA"
      >
        {/* Bloco 1: Confirmados nas fontes */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <h4 className="font-display text-sm font-bold text-white">
              Parte A — Dados Confirmados nas Fontes Pesquisadas
            </h4>
            <StatusIndicator
              status={
                dossier?.company.produtosEServicos.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SubCategoryBlock
              title="Produtos e Serviços Encontrados"
              status={
                dossier?.company.produtosEServicos.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'
              }
            >
              <ProvenanceValueList
                items={dossier?.company.produtosEServicos || []}
                emptyText="Nenhum catálogo detalhado de produtos ou serviços encontrado nas páginas acessíveis."
              />
            </SubCategoryBlock>

            <SubCategoryBlock
              title="Categorias, Descrições e Preços Detectados"
              status={
                derived.descriptions.length ||
                derived.detectedPrices.length ||
                dossier?.moduleA.categoryHint
                  ? 'CONFIRMADO'
                  : 'NAO_ENCONTRADO'
              }
            >
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-300">Categorias identificadas</p>
                  <p className="mt-0.5 text-slate-200">
                    {dossier?.moduleA.categoryHint ||
                      dossier?.company.cnpjOficial?.atividadePrincipal ||
                      'Não encontrada nas fontes.'}
                  </p>
                </div>

                <div>
                  <p className="font-semibold text-slate-300">Descrições públicas</p>
                  {derived.descriptions.length > 0 ? (
                    <ul className="mt-1 space-y-1.5 text-slate-300">
                      {derived.descriptions.slice(0, 4).map((d, i) => (
                        <li key={i}>
                          <strong className="text-slate-100">{d.title}:</strong> {d.description}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-0.5 text-slate-400">Nenhuma descrição pública extraída.</p>
                  )}
                </div>

                <div>
                  <p className="font-semibold text-slate-300">Preços divulgados</p>
                  {derived.detectedPrices.length > 0 ? (
                    <ul className="mt-1 space-y-1 font-mono text-emerald-300 tabular-nums">
                      {derived.detectedPrices.map((pr, i) => (
                        <li key={i}>
                          {pr.text}{' '}
                          <span className="font-sans text-[11px] text-slate-500">
                            ({getHostnameLabel(pr.source)})
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-0.5 text-slate-400">
                      NÃO ENCONTRADO — nenhum preço em R$ divulgado publicamente.
                    </p>
                  )}
                </div>
              </div>
            </SubCategoryBlock>
          </div>

          <SubCategoryBlock
            title={`Fotografias Relacionadas (${dossier?.company.fotografiasPublicas.length || 0})`}
            status={
              dossier?.company.fotografiasPublicas.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'
            }
          >
            {dossier?.company.fotografiasPublicas.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {dossier.company.fotografiasPublicas.slice(0, 6).map((photo, idx) => (
                  <ReportPhotoTile
                    key={photo.value}
                    url={photo.value}
                    alt={`Fotografia pública ${idx + 1} de ${companyName}`}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Nenhuma fotografia pública confirmada foi retornada pelas fontes acessíveis.
              </p>
            )}
          </SubCategoryBlock>
        </div>

        {/* Bloco 2: Sugestões da IA */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <h4 className="font-display text-sm font-bold text-white">
              Parte B — Categorias, Estrutura de Catálogo e Sugestões da IA
            </h4>
            <StatusIndicator status="PROPOSTA" />
          </div>

          {sec3 && (
            <SubCategoryBlock
              title="Organização Proposta para Produtos e Serviços"
              status="PROPOSTA"
            >
              <StructuredProseList items={structureProseBlocks(sec3.proposedArchitecture)} />
              {sec3.highlights.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-slate-800/80 pt-3 text-xs text-cyan-200/90">
                  {sec3.highlights.map((h, i) => (
                    <li key={i}>— {h}</li>
                  ))}
                </ul>
              )}
            </SubCategoryBlock>
          )}
        </div>
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 04 — PRESENÇA DIGITAL                                        */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[3]}
        isExpanded={expandedChapters[4]}
        onToggle={() => toggleChapter(4)}
        onCopySection={() => handleCopySection(4)}
        copied={copiedChapter === 4}
        summaryHint={`${derived.publicLinks.length} link(s) público(s) mapeado(s)`}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SubCategoryBlock
            title="Google Maps"
            status={
              dossier?.moduleA.canonicalUrl || dossier?.company.localizacao.mapsUrl
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            {isSafeHttpUrl(dossier?.company.localizacao.mapsUrl || dossier?.moduleA.canonicalUrl) ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SafeExternalLink
                    url={dossier!.company.localizacao.mapsUrl || dossier!.moduleA.canonicalUrl}
                    label="Ficha no Google Maps"
                  />
                  <CopyLinkButton
                    url={dossier!.company.localizacao.mapsUrl || dossier!.moduleA.canonicalUrl}
                    compact
                  />
                </div>
                {dossier?.moduleA.ratingHint && (
                  <p className="font-mono text-xs text-slate-400 tabular-nums">
                    Avaliação: {dossier.moduleA.ratingHint} ({dossier.moduleA.reviewCountHint || '0'} avaliações)
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Link do Google Maps não disponível.</p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Google Search"
            status={
              dossier?.sources.some(
                (s) =>
                  s.engine === 'google_search' &&
                  (s.relevance === 'CONFIRMADO' || s.relevance === 'PROVAVEL')
              )
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            {(() => {
              const googleHits = (dossier?.sources || []).filter(
                (s) =>
                  s.engine === 'google_search' &&
                  (s.relevance === 'CONFIRMADO' || s.relevance === 'PROVAVEL')
              );
              if (googleHits.length === 0) {
                return (
                  <p className="text-xs text-slate-400">
                    Sem resultados confirmados diretamente pelo índice Google Search.
                  </p>
                );
              }
              return (
                <ul className="space-y-2 text-xs">
                  {googleHits.slice(0, 4).map((hit) => (
                    <li key={hit.id} className="flex items-center justify-between gap-2">
                      <SafeExternalLink url={hit.url} label={hit.title || getHostnameLabel(hit.url)} />
                      <CopyLinkButton url={hit.url} compact />
                    </li>
                  ))}
                </ul>
              );
            })()}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Site Oficial"
            status={dossier?.company.siteOficial.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            <ProvenanceValueList
              items={dossier?.company.siteOficial || []}
              isUrl
              emptyText="Site oficial próprio não encontrado."
            />
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Instagram"
            status={dossier?.company.instagram.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            <ProvenanceValueList
              items={dossier?.company.instagram || []}
              isUrl
              emptyText="Perfil do Instagram não encontrado."
            />
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Facebook"
            status={dossier?.company.facebook.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
          >
            <ProvenanceValueList
              items={dossier?.company.facebook || []}
              isUrl
              emptyText="Página do Facebook não encontrada."
            />
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Outras Plataformas"
            status={
              dossier?.company.outrasPaginas.length || derived.otherSocials.length
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            {dossier?.company.outrasPaginas.length || derived.otherSocials.length ? (
              <div className="space-y-2.5">
                {derived.otherSocials.map((s) => (
                  <div key={s.url} className="flex items-center justify-between gap-2 text-xs">
                    <SafeExternalLink url={s.url} label={`${s.platform}: ${getHostnameLabel(s.url)}`} />
                    <CopyLinkButton url={s.url} compact />
                  </div>
                ))}
                <ProvenanceValueList items={dossier?.company.outrasPaginas || []} isUrl />
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Nenhuma outra plataforma (TikTok, LinkedIn, YouTube, catálogos) confirmada.
              </p>
            )}
          </SubCategoryBlock>
        </div>

        {derived.publicLinks.length > 0 && (
          <SubCategoryBlock
            title={`Links Públicos Relacionados (${derived.publicLinks.length})`}
            status="CONFIRMADO"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Canal / Título</th>
                    <th className="py-2 pr-3 font-medium">Link Público</th>
                    <th className="py-2 pr-3 font-medium">Classificação</th>
                    <th className="py-2 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {derived.publicLinks.map((lnk) => (
                    <tr key={lnk.url}>
                      <td className="py-2.5 pr-3 font-medium text-slate-200 max-w-[220px] truncate">
                        {lnk.label}
                      </td>
                      <td className="py-2.5 pr-3 max-w-[280px]">
                        <SafeExternalLink url={lnk.url} />
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusIndicator
                          status={lnk.relevance === 'CONFIRMADO' ? 'CONFIRMADO' : 'PROVAVEL'}
                        />
                      </td>
                      <td className="py-2.5 text-right">
                        <CopyLinkButton url={lnk.url} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SubCategoryBlock>
        )}

        <SectionAiSynthesis proposal={proposal} sectionNumber={4} />
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 05 — PESQUISA E FONTES CONSULTADAS                           */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[4]}
        isExpanded={expandedChapters[5]}
        onToggle={() => toggleChapter(5)}
        onCopySection={() => handleCopySection(5)}
        copied={copiedChapter === 5}
        summaryHint={`${validSources.length} relevante(s) · ${discardedSources.length} descartada(s)`}
      >
        {dossier ? (
          <>
            {/* Mecanismos Utilizados */}
            <SubCategoryBlock title="Mecanismos Utilizados" status="CONFIRMADO">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {dossier.moduleB.engineStatuses.map((eng) => (
                  <div
                    key={eng.engine}
                    className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{eng.label}</span>
                      <span className="font-mono text-[11px] text-cyan-300 tabular-nums">
                        {eng.itemsFound} itens
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Status: <span className="text-slate-200">{eng.status}</span>
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {eng.detail}
                    </p>
                  </div>
                ))}
              </div>
            </SubCategoryBlock>

            {/* Consultas Realizadas */}
            {dossier.moduleB.queriesExecuted.length > 0 && (
              <SubCategoryBlock
                title={`Consultas Realizadas (${dossier.moduleB.queriesExecuted.length})`}
                status="CONFIRMADO"
              >
                {dossier.moduleB.queryHistory.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3 font-medium">Consulta Executada</th>
                          <th className="py-2 pr-3 font-medium">Mecanismo</th>
                          <th className="py-2 pr-3 font-medium text-right">Brutos</th>
                          <th className="py-2 pr-3 font-medium text-right">Relevantes</th>
                          <th className="py-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {dossier.moduleB.queryHistory.map((qh, i) => (
                          <tr key={i}>
                            <td className="py-2 pr-3 font-mono text-slate-200">{qh.query}</td>
                            <td className="py-2 pr-3 text-slate-400">{qh.engine}</td>
                            <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                              {qh.rawCount}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono text-cyan-300 tabular-nums">
                              {qh.relevantCount}
                            </td>
                            <td className="py-2 text-right text-slate-300">{qh.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <ul className="space-y-1 font-mono text-xs text-cyan-300">
                    {dossier.moduleB.queriesExecuted.map((q, i) => (
                      <li key={i}>• {q}</li>
                    ))}
                  </ul>
                )}
              </SubCategoryBlock>
            )}

            {/* Fontes Encontradas & Links Reais */}
            <SubCategoryBlock
              title={`Fontes Encontradas e Status de Acesso (${validSources.length})`}
              status={validSources.length ? 'CONFIRMADO' : 'NAO_ENCONTRADO'}
            >
              {validSources.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Fonte & Link Real</th>
                        <th className="py-2 pr-3 font-medium">Classificação</th>
                        <th className="py-2 pr-3 font-medium">Status de Acesso</th>
                        <th className="py-2 pr-3 font-medium">Justificativa</th>
                        <th className="py-2 text-right font-medium">Copiar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {validSources.map((src) => (
                        <tr key={src.id} className="align-top">
                          <td className="py-3 pr-3 max-w-[260px]">
                            <span className="block font-mono text-[10px] text-slate-500">
                              {src.engine}
                            </span>
                            <SafeExternalLink
                              url={src.url}
                              label={src.title || src.url}
                              className="mt-0.5 font-medium"
                            />
                            <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                              {src.url}
                            </span>
                          </td>
                          <td className="py-3 pr-3">
                            <StatusIndicator
                              status={src.relevance === 'CONFIRMADO' ? 'CONFIRMADO' : 'PROVAVEL'}
                            />
                            <span className="mt-0.5 block font-mono text-[10px] text-slate-500 tabular-nums">
                              Score: {src.relevanceScore}
                            </span>
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">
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
                          <td className="py-3 pr-3 max-w-[240px] text-slate-300 leading-relaxed">
                            {src.relevanceReason}
                          </td>
                          <td className="py-3 text-right">
                            <CopyLinkButton url={src.url} compact />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Nenhuma fonte externa classificada como confirmada ou provável.
                </p>
              )}
            </SubCategoryBlock>

            {/* Resultados Descartados */}
            <SubCategoryBlock
              title={`Resultados Descartados e Motivos (${discardedSources.length})`}
              subtitle="Mantidos separados para transparência total da auditoria."
            >
              {discardedSources.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Resultado / Link</th>
                        <th className="py-2 pr-3 font-medium">Mecanismo</th>
                        <th className="py-2 pr-3 font-medium">Motivo do Descarte</th>
                        <th className="py-2 text-right font-medium">Copiar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {discardedSources.map((src) => (
                        <tr key={src.id} className="align-top">
                          <td className="py-2.5 pr-3 max-w-[260px]">
                            <SafeExternalLink
                              url={src.url}
                              label={src.title || src.url}
                              className="text-slate-300"
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-slate-400">{src.engine}</td>
                          <td className="py-2.5 pr-3 text-rose-300/90 leading-relaxed">
                            {src.relevanceReason}
                          </td>
                          <td className="py-2.5 text-right">
                            <CopyLinkButton url={src.url} compact />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Nenhum resultado descartado registrado nesta pesquisa.
                </p>
              )}
            </SubCategoryBlock>
          </>
        ) : null}

        <SectionAiSynthesis proposal={proposal} sectionNumber={5} />
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 06 — INFORMAÇÕES NÃO ENCONTRADAS                             */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[5]}
        isExpanded={expandedChapters[6]}
        onToggle={() => toggleChapter(6)}
        onCopySection={() => handleCopySection(6)}
        copied={copiedChapter === 6}
        summaryHint={`${missingChecklist.length} item(ns) pendente(s) ou ausente(s)`}
      >
        <SubCategoryBlock
          title="Lista Organizada de Dados Pendentes e Ausentes"
          status={missingChecklist.length > 0 ? 'PENDENTE' : 'CONFIRMADO'}
          subtitle="Cada campo exibe explicitamente seu status de coleta: Não encontrado, Aguardando confirmação, Acesso bloqueado ou Não aplicável."
        >
          {missingChecklist.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Informação / Campo</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium">Detalhamento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {missingChecklist.map((item, idx) => (
                    <tr key={`${item.field}-${idx}`} className="align-top">
                      <td className="py-3 pr-3 font-semibold text-slate-100 whitespace-nowrap">
                        {item.field}
                      </td>
                      <td className="py-3 pr-3">
                        <MissingStatusIndicator status={item.status} />
                      </td>
                      <td className="py-3 text-slate-300 leading-relaxed">{item.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-emerald-300">
              Todos os campos principais investigados foram confirmados nas fontes.
            </p>
          )}
        </SubCategoryBlock>

        <SectionAiSynthesis proposal={proposal} sectionNumber={6} />
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 07 — ANÁLISE COMERCIAL E POSICIONAMENTO                      */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[6]}
        isExpanded={expandedChapters[7]}
        onToggle={() => toggleChapter(7)}
        onCopySection={() => handleCopySection(7)}
        copied={copiedChapter === 7}
        summaryHint="Separação explícita entre fatos confirmados e análise"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SubCategoryBlock
            title="Segmento, Posicionamento e Diferenciais Confirmados"
            status={
              dossier?.company.posicionamentoComercial.length ||
              dossier?.company.diferenciaisComerciais.length
                ? 'CONFIRMADO'
                : 'NAO_ENCONTRADO'
            }
          >
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-semibold text-slate-300">Segmento identificado</p>
                <p className="mt-1 text-sm text-slate-100">
                  {dossier?.moduleA.categoryHint ||
                    dossier?.company.cnpjOficial?.atividadePrincipal ||
                    proposal.appConcept.commercialSegment}
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-300">Posicionamento identificado</p>
                <div className="mt-1">
                  <ProvenanceValueList
                    items={dossier?.company.posicionamentoComercial || []}
                    emptyText="Posicionamento institucional não explicitado diretamente nas fontes."
                  />
                </div>
              </div>
              <div>
                <p className="font-semibold text-slate-300">Diferenciais confirmados</p>
                <div className="mt-1">
                  <ProvenanceValueList
                    items={dossier?.company.diferenciaisComerciais || []}
                    emptyText="Nenhum diferencial competitivo formal extraído das fontes."
                  />
                </div>
              </div>
              {dossier?.company.avaliacoesEComentarios.length ? (
                <div>
                  <p className="font-semibold text-slate-300">
                    Indícios de Perfil de Clientes (Avaliações)
                  </p>
                  <div className="mt-1">
                    <ProvenanceValueList items={dossier.company.avaliacoesEComentarios} />
                  </div>
                </div>
              ) : null}
            </div>
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Público-Alvo, Oportunidades e Recomendações Estratégicas"
            status="PROPOSTA"
          >
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-semibold text-cyan-300">Público-alvo proposto</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-200">
                  {proposal.appConcept.targetAudience}
                </p>
              </div>
              <div>
                <p className="font-semibold text-cyan-300">Oportunidades comerciais</p>
                <ul className="mt-1.5 space-y-1.5 text-sm text-slate-300">
                  {proposal.strategies.commercialOpportunities.map((op, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                      <span>{op}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {sec7 && (
                <div>
                  <p className="font-semibold text-cyan-300">Recomendações estratégicas</p>
                  <div className="mt-1.5">
                    <StructuredProseList items={structureProseBlocks(sec7.proposedArchitecture)} />
                  </div>
                </div>
              )}
            </div>
          </SubCategoryBlock>
        </div>
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 08 — IDENTIDADE VISUAL                                       */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[7]}
        isExpanded={expandedChapters[8]}
        onToggle={() => toggleChapter(8)}
        onCopySection={() => handleCopySection(8)}
        copied={copiedChapter === 8}
        summaryHint={`${proposal.visualIdentity.palette.length} cores HEX · ${proposal.visualIdentity.typography.displayFont}`}
      >
        {/* Referências visuais reais extraídas */}
        <SubCategoryBlock
          title="Referências Visuais Extraídas das Fontes"
          status={
            dossier?.company.identidadeVisualClues.coresDetectadas.length
              ? 'CONFIRMADO'
              : 'NAO_ENCONTRADO'
          }
        >
          {dossier?.company.identidadeVisualClues.coresDetectadas.length ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3">
                {dossier.company.identidadeVisualClues.coresDetectadas.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => handleCopyHex(hex)}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs hover:border-cyan-500/60"
                  >
                    <span
                      className="h-5 w-5 rounded border border-white/15"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="font-mono text-slate-200">{hex}</span>
                  </button>
                ))}
              </div>
              {dossier.company.identidadeVisualClues.observacoes.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-400">
                  {dossier.company.identidadeVisualClues.observacoes.map((obs, i) => (
                    <li key={i}>{obs}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Nenhuma cor CSS ou token de marca oficial detectado nas páginas públicas; paleta abaixo foi projetada sob medida.
            </p>
          )}
        </SubCategoryBlock>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Paleta HEX com amostras clicáveis */}
          <div className="lg:col-span-7">
            <SubCategoryBlock
              title="Paleta de Cores & Códigos HEX"
              status="PROPOSTA"
              subtitle="Clique em qualquer amostra de cor para copiar o código HEX."
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {proposal.visualIdentity.palette.map((swatch, idx) => (
                  <button
                    key={`${swatch.hex}-${idx}`}
                    type="button"
                    onClick={() => handleCopyHex(swatch.hex)}
                    className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition-colors hover:border-cyan-500/60"
                  >
                    <span
                      className="mt-0.5 h-11 w-11 shrink-0 rounded-lg border border-white/15 shadow-inner"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-white">
                          {swatch.role}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-cyan-300 shrink-0">
                          {copiedHex === swatch.hex ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              {swatch.hex}
                              <Copy className="h-3 w-3 opacity-60" />
                            </>
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-snug text-slate-400">
                        {swatch.rationale}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </SubCategoryBlock>
          </div>

          {/* Tipografia & Efeitos 3D */}
          <div className="space-y-4 lg:col-span-5">
            <SubCategoryBlock title="Tipografia Recomendada" status="PROPOSTA">
              <div className="flex items-center gap-2 text-xs text-cyan-300">
                <Type className="h-4 w-4" />
                <span>Hierarquia tipográfica em 3 famílias</span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <div>
                  <dt className="text-slate-500">Display</dt>
                  <dd className="mt-0.5 font-semibold text-slate-100">
                    {proposal.visualIdentity.typography.displayFont}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Corpo</dt>
                  <dd className="mt-0.5 font-semibold text-slate-100">
                    {proposal.visualIdentity.typography.bodyFont}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Dados</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-100">
                    {proposal.visualIdentity.typography.monoFont}
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {proposal.visualIdentity.typography.rationale}
              </p>
            </SubCategoryBlock>

            <SubCategoryBlock title="Estilo Gráfico, Direção de Arte e Efeitos 3D" status="PROPOSTA">
              <p className="text-xs leading-relaxed text-slate-300">
                {proposal.visualIdentity.style3DAndEffects}
              </p>
            </SubCategoryBlock>
          </div>
        </div>

        {(sec9 || sec14) && (
          <SubCategoryBlock title="Conceito Visual e Direção de Arte Detalhada" status="PROPOSTA">
            <StructuredProseList
              items={[
                ...structureProseBlocks(sec9?.proposedArchitecture),
                ...structureProseBlocks(sec14?.proposedArchitecture),
              ]}
            />
          </SubCategoryBlock>
        )}
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 09 — CONCEITO DO APLICATIVO                                  */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[8]}
        isExpanded={expandedChapters[9]}
        onToggle={() => toggleChapter(9)}
        onCopySection={() => handleCopySection(9)}
        copied={copiedChapter === 9}
        summaryHint={proposal.appConcept.appNameSuggestion}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SubCategoryBlock title="Nome Proposto" status="PROPOSTA">
            <p className="font-display text-lg font-bold text-white">
              {proposal.appConcept.appNameSuggestion}
            </p>
          </SubCategoryBlock>

          <SubCategoryBlock title="Proposta de Valor" status="PROPOSTA">
            <p className="text-sm font-medium text-cyan-200">{proposal.appConcept.tagline}</p>
          </SubCategoryBlock>

          <SubCategoryBlock title="Público-Alvo do Aplicativo" status="PROPOSTA">
            <p className="text-sm leading-relaxed text-slate-200">
              {proposal.appConcept.targetAudience}
            </p>
          </SubCategoryBlock>

          <SubCategoryBlock title="Objetivo Central" status="PROPOSTA">
            <p className="text-sm leading-relaxed text-slate-300">
              {proposal.appConcept.objective}
            </p>
          </SubCategoryBlock>

          <SubCategoryBlock title="Funcionalidade Principal" status="PROPOSTA">
            <p className="text-sm leading-relaxed text-slate-300">
              {proposal.screensArchitecture[0]?.objective ||
                proposal.strategies.whatsappStrategy}
            </p>
          </SubCategoryBlock>

          <SubCategoryBlock title="Experiência Desejada" status="PROPOSTA">
            <p className="text-sm leading-relaxed text-slate-300">
              {proposal.visualIdentity.style3DAndEffects}
            </p>
          </SubCategoryBlock>
        </div>

        {sec8 && <SectionAiSynthesis proposal={proposal} sectionNumber={8} />}
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 10 — ARQUITETURA COMPLETA DAS TELAS                          */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[9]}
        isExpanded={expandedChapters[10]}
        onToggle={() => toggleChapter(10)}
        onCopySection={() => handleCopySection(10)}
        copied={copiedChapter === 10}
        summaryHint={`${proposal.screensArchitecture.length} telas em subcapítulos`}
      >
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Layers className="h-4 w-4 text-cyan-300" />
          <span>
            Cada tela do aplicativo possui um capítulo dedicado com rota, objetivo, elementos visuais, componentes, botões, funcionalidades, interações, animações e navegação.
          </span>
        </div>

        <div className="space-y-4">
          {proposal.screensArchitecture.map((scr, idx) => (
            <ScreenSubChapterCard
              key={`${scr.route}-${idx}`}
              screen={scr}
              index={idx}
              allScreens={proposal.screensArchitecture}
            />
          ))}
        </div>

        {sec10 && <SectionAiSynthesis proposal={proposal} sectionNumber={10} />}
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 11 — ESTRATÉGIA DE CONVERSÃO                                 */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[10]}
        isExpanded={expandedChapters[11]}
        onToggle={() => toggleChapter(11)}
        onCopySection={() => handleCopySection(11)}
        copied={copiedChapter === 11}
        summaryHint="WhatsApp, pedidos, orçamentos e redes sociais"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SubCategoryBlock
            title="WhatsApp & Atendimento Direto"
            status={dossier?.company.whatsapp.length ? 'CONFIRMADO' : 'PROPOSTA'}
          >
            <p className="text-sm leading-relaxed text-slate-300">
              {proposal.strategies.whatsappStrategy}
            </p>
            {dossier?.company.whatsapp.length ? (
              <div className="mt-3 border-t border-slate-800/80 pt-3">
                <p className="text-[11px] font-semibold text-emerald-300">
                  Canal WhatsApp confirmado para ligação imediata:
                </p>
                <div className="mt-1">
                  <ProvenanceValueList items={dossier.company.whatsapp} isUrl />
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-amber-300">
                Status do link: PENDENTE — configurar número oficial antes da publicação.
              </p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock title="Redes Sociais & Compartilhamento" status="PROPOSTA">
            <p className="text-sm leading-relaxed text-slate-300">
              {proposal.strategies.socialMediaStrategy}
            </p>
          </SubCategoryBlock>
        </div>

        <SubCategoryBlock
          title="Pedidos, Orçamentos e Estratégias para Aumentar Conversões"
          status="PROPOSTA"
        >
          <ul className="space-y-2 text-sm text-slate-300">
            {proposal.strategies.commercialOpportunities.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {sec11 && (
            <div className="mt-4 border-t border-slate-800/80 pt-4">
              <StructuredProseList items={structureProseBlocks(sec11.proposedArchitecture)} />
            </div>
          )}
        </SubCategoryBlock>
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 12 — INTEGRAÇÕES RECOMENDADAS                                */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[11]}
        isExpanded={expandedChapters[12]}
        onToggle={() => toggleChapter(12)}
        onCopySection={() => handleCopySection(12)}
        copied={copiedChapter === 12}
        summaryHint={`${proposal.strategies.recommendedIntegrations.length} integrações mapeadas`}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SubCategoryBlock
            title="Google Maps"
            status={
              dossier?.company.localizacao.coordinates || dossier?.moduleA.canonicalUrl
                ? 'CONFIRMADO'
                : 'PENDENTE'
            }
          >
            <p className="text-xs leading-relaxed text-slate-300">
              Integração de mapa interativo, rota "Como Chegar" e cartão de endereço com coordenadas reais.
            </p>
            {isSafeHttpUrl(dossier?.company.localizacao.mapsUrl) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <SafeExternalLink
                  url={dossier!.company.localizacao.mapsUrl}
                  label="Link pronto para incorporação"
                />
                <CopyLinkButton url={dossier!.company.localizacao.mapsUrl} compact />
              </div>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="WhatsApp"
            status={dossier?.company.whatsapp.length ? 'CONFIRMADO' : 'PENDENTE'}
          >
            <p className="text-xs leading-relaxed text-slate-300">
              Botão flutuante e gatilhos de orçamento com mensagem pré-preenchida por item/serviço.
            </p>
            {!dossier?.company.whatsapp.length && (
              <p className="mt-2 text-[11px] text-amber-300">
                Pendente: informar número oficial de WhatsApp da empresa.
              </p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Redes Sociais"
            status={
              dossier?.company.instagram.length || dossier?.company.facebook.length
                ? 'CONFIRMADO'
                : 'PENDENTE'
            }
          >
            <p className="text-xs leading-relaxed text-slate-300">
              Links diretos para perfis sociais oficiais, prova social e vitrine de novidades.
            </p>
          </SubCategoryBlock>

          <SubCategoryBlock title="Compartilhamento" status="PROPOSTA">
            <p className="text-xs leading-relaxed text-slate-300">
              Botão nativo Web Share API com fallback de cópia de link para divulgação rápida em grupos e clientes.
            </p>
          </SubCategoryBlock>
        </div>

        <SubCategoryBlock
          title="Serviços Externos e Integrações Futuras"
          status="PROPOSTA"
        >
          <ul className="space-y-2 text-sm text-slate-300">
            {proposal.strategies.recommendedIntegrations.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {sec13 && (
            <div className="mt-4 border-t border-slate-800/80 pt-4">
              <StructuredProseList items={structureProseBlocks(sec13.proposedArchitecture)} />
            </div>
          )}
        </SubCategoryBlock>
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 13 — EXPERIÊNCIA DO USUÁRIO E DESIGN                         */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[12]}
        isExpanded={expandedChapters[13]}
        onToggle={() => toggleChapter(13)}
        onCopySection={() => handleCopySection(13)}
        copied={copiedChapter === 13}
        summaryHint="Navegação, responsividade, acessibilidade e direção de arte"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(
            [
              {
                key: 'navegacao',
                title: 'Navegação',
                fallback:
                  'Navegação intuitiva por barra superior no desktop e barra inferior acessível no mobile.',
              },
              {
                key: 'responsividade',
                title: 'Responsividade',
                fallback:
                  'Layout fluido adaptado de smartphones compactos a monitores widescreen.',
              },
              {
                key: 'acessibilidade',
                title: 'Acessibilidade',
                fallback:
                  'Contraste WCAG AA, foco visível em teclado, textos alternativos e alvos de toque confortáveis.',
              },
              {
                key: 'microinteracoes',
                title: 'Microinterações',
                fallback:
                  'Feedback visual imediato ao clicar em botões, copiar links, abrir detalhes ou enviar solicitações.',
              },
              {
                key: 'animacoes',
                title: 'Animações',
                fallback:
                  'Transições suaves baseadas em GPU (transform e opacity) respeitando prefers-reduced-motion.',
              },
              {
                key: 'mobile',
                title: 'Comportamento Mobile',
                fallback:
                  'Prioridade mobile-first com ações principais ao alcance do polegar e carregamento leve.',
              },
            ] as const
          ).map((cat) => (
            <SubCategoryBlock key={cat.key} title={cat.title} status="PROPOSTA">
              {uxCategories.grouped[cat.key].length > 0 ? (
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                  {uxCategories.grouped[cat.key].map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs leading-relaxed text-slate-300">{cat.fallback}</p>
              )}
            </SubCategoryBlock>
          ))}
        </div>

        <SubCategoryBlock title="Direção de Arte e Diretrizes Complementares" status="PROPOSTA">
          <p className="text-sm leading-relaxed text-slate-200">
            {proposal.visualIdentity.style3DAndEffects}
          </p>
          {(uxCategories.grouped.arte.length > 0 || uxCategories.remaining.length > 0) && (
            <ul className="mt-3 space-y-2 border-t border-slate-800/80 pt-3 text-xs leading-relaxed text-slate-300">
              {[...uxCategories.grouped.arte, ...uxCategories.remaining].map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          )}
        </SubCategoryBlock>
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 14 — ARQUITETURA TÉCNICA                                     */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[13]}
        isExpanded={expandedChapters[14]}
        onToggle={() => toggleChapter(14)}
        onCopySection={() => handleCopySection(14)}
        copied={copiedChapter === 14}
        summaryHint="Stack, componentes, dados, persistência e segurança"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(
            [
              {
                key: 'tecnologias',
                title: 'Tecnologias Recomendadas',
                fallback:
                  'React + TypeScript + Tailwind CSS com ícones Lucide e animações performáticas.',
              },
              {
                key: 'arquivos',
                title: 'Estrutura de Arquivos',
                fallback:
                  'Separação modular em src/pages, src/components, src/data e src/types.',
              },
              {
                key: 'componentes',
                title: 'Componentes',
                fallback:
                  'Componentes reutilizáveis para cabeçalho, vitrine de itens, filtros, cards 3D e CTAs de conversão.',
              },
              {
                key: 'dados',
                title: 'Dados',
                fallback:
                  'Tipagem estrita em TypeScript separando dados reais da empresa do catálogo de exibição.',
              },
              {
                key: 'persistencia',
                title: 'Persistência',
                fallback:
                  'Estado local para carrinho/orçamento/favoritos com persistência opcional em localStorage.',
              },
              {
                key: 'configuracoes',
                title: 'Configurações',
                fallback:
                  'Variáveis de ambiente seguras e metadados SEO/OpenGraph configurados no HTML raiz.',
              },
              {
                key: 'seguranca',
                title: 'Segurança',
                fallback:
                  'Sanitização de links externos, ausência de segredos no frontend e validação de formulários.',
              },
            ] as const
          ).map((cat) => (
            <SubCategoryBlock key={cat.key} title={cat.title} status="PROPOSTA">
              {techCategories.grouped[cat.key].length > 0 ? (
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                  {techCategories.grouped[cat.key].map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs leading-relaxed text-slate-300">{cat.fallback}</p>
              )}
            </SubCategoryBlock>
          ))}

          <SubCategoryBlock title="Requisitos de Implementação" status="PROPOSTA">
            <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
              {techCategories.remaining.length > 0 ? (
                techCategories.remaining.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                    <span>{pt}</span>
                  </li>
                ))
              ) : (
                <li>
                  Build limpo com TypeScript sem erros, responsividade validada e links oficiais conferidos.
                </li>
              )}
            </ul>
          </SubCategoryBlock>
        </div>
      </ChapterAccordion>

      {/* ===================================================================== */}
      {/* CAPÍTULO 15 — RECOMENDAÇÕES E PLANO DE IMPLEMENTAÇÃO                  */}
      {/* ===================================================================== */}
      <ChapterAccordion
        chapter={REPORT_CHAPTERS[14]}
        isExpanded={expandedChapters[15]}
        onToggle={() => toggleChapter(15)}
        onCopySection={() => handleCopySection(15)}
        copied={copiedChapter === 15}
        summaryHint="Pendências, prioridades e próximas etapas"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SubCategoryBlock
            title="Dados que Precisam ser Preenchidos"
            status={
              missingChecklist.some((m) => m.status !== 'Não aplicável')
                ? 'PENDENTE'
                : 'CONFIRMADO'
            }
          >
            {missingChecklist.filter((m) => m.status !== 'Não aplicável').length > 0 ? (
              <ul className="space-y-2 text-xs">
                {missingChecklist
                  .filter((m) => m.status !== 'Não aplicável')
                  .map((item, i) => (
                    <li
                      key={i}
                      className="flex items-start justify-between gap-3 border-b border-slate-800/60 pb-2 last:border-b-0 last:pb-0"
                    >
                      <div>
                        <p className="font-semibold text-slate-100">{item.field}</p>
                        <p className="text-slate-400">{item.detail}</p>
                      </div>
                      <MissingStatusIndicator status={item.status} />
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-300">
                Nenhum dado obrigatório pendente identificado.
              </p>
            )}
          </SubCategoryBlock>

          <SubCategoryBlock title="Recursos que Precisam ser Configurados" status="PENDENTE">
            <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
              {proposal.strategies.recommendedIntegrations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </SubCategoryBlock>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SubCategoryBlock title="Pendências Antes da Publicação" status="PENDENTE">
            <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                • Revisar e confirmar todos os contatos comerciais (telefone, WhatsApp, e-mail e horários).
              </li>
              {dossier && dossier.divergences.length > 0 && (
                <li>
                  • Resolver {dossier.divergences.length} divergência(s) detectada(s) entre fontes públicas.
                </li>
              )}
              {dossier && dossier.blockedSources.length > 0 && (
                <li>
                  • Validar manualmente {dossier.blockedSources.length} URL(s) que tiveram restrição de leitura automática.
                </li>
              )}
              <li>
                • Substituir placeholders de imagens ou preços que estejam marcados como NÃO ENCONTRADO por ativos oficiais da empresa.
              </li>
            </ul>
          </SubCategoryBlock>

          <SubCategoryBlock
            title="Prioridades de Desenvolvimento e Próximas Etapas"
            status="PROPOSTA"
          >
            <ol className="space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                <strong className="text-white">Fase 1 — Base & Identidade:</strong> Configurar paleta HEX, tipografia, cabeçalho e tela inicial com foco na proposta de valor.
              </li>
              <li>
                <strong className="text-white">Fase 2 — Telas & Catálogo:</strong> Implementar as {proposal.screensArchitecture.length} telas especificadas no Capítulo 10 com dados confirmados.
              </li>
              <li>
                <strong className="text-white">Fase 3 — Conversão & Publicação:</strong> Conectar WhatsApp, Google Maps, redes sociais e executar build de produção.
              </li>
            </ol>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
              <span className="text-xs text-slate-400">
                Pronto para gerar o aplicativo externamente:
              </span>
              <button
                type="button"
                onClick={onGoToPrompt}
                className="vira-button-3d inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition-transform hover:brightness-105 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                Abrir Prompt Final
              </button>
            </div>
          </SubCategoryBlock>
        </div>
      </ChapterAccordion>
    </div>
  );
}
