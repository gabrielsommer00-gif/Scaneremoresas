import { useMemo, useState } from 'react';
import { Check, Copy, Download, Layers, Terminal } from 'lucide-react';
import { ArchitecturalProposal, ConsolidatedDossier } from '../types/scanner';
import { copyTextWithFallback } from './report/ReportPrimitives';

interface FinalPromptViewProps {
  promptText: string;
  businessName: string;
  proposal?: ArchitecturalProposal;
  dossier?: ConsolidatedDossier | null;
}

interface ModularPromptItem {
  id: string;
  moduleCode: string;
  title: string;
  description: string;
  content: string;
}

function buildModularPrompts(
  proposal?: ArchitecturalProposal,
  dossier?: ConsolidatedDossier | null
): ModularPromptItem[] {
  if (!proposal) return [];

  const companyName =
    dossier?.company.nomeComercial[0]?.value ||
    dossier?.moduleA.businessName ||
    proposal.appConcept.appNameSuggestion;

  const paletteLines = proposal.visualIdentity.palette
    .map((p) => `- ${p.role}: ${p.hex} (${p.rationale})`)
    .join('\n');

  const screensContent = proposal.screensArchitecture
    .map(
      (s, idx) =>
        `Tela ${idx + 1}: ${s.name} (${s.route})\nObjetivo: ${s.objective}\nElementos: ${s.mainElements.join('; ')}\nBotões/Ações: ${s.buttonsAndActions.join('; ')}\n3D & Animações: ${s.effects3DAndMotion}`
    )
    .join('\n\n');

  const verifiedFactsLines: string[] = [
    `Nome comercial: ${companyName}`,
    `Endereço: ${dossier?.company.endereco.map((e) => e.value).join(' | ') || dossier?.moduleA.addressHint || 'Não encontrado (preencher manualmente)'}`,
    `Telefone: ${dossier?.company.telefones.map((t) => t.value).join(' | ') || 'Não encontrado'}`,
    `WhatsApp: ${dossier?.company.whatsapp.map((w) => w.value).join(' | ') || 'Não encontrado'}`,
    `Site oficial: ${dossier?.company.siteOficial.map((s) => s.value).join(' | ') || 'Não encontrado'}`,
    `Instagram: ${dossier?.company.instagram.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `Google Maps: ${dossier?.company.localizacao.mapsUrl || dossier?.moduleA.canonicalUrl || 'Não encontrado'}`,
  ];

  return [
    {
      id: 'mod-conceito-identidade',
      moduleCode: 'Módulo 01',
      title: 'Conceito, Identidade Visual 3D e Tipografia',
      description: 'Paleta HEX exata, fontes Display/Corpo/Mono e direção de arte 3D.',
      content: [
        `# MÓDULO 01 — CONCEITO E IDENTIDADE VISUAL (${companyName})`,
        `Nome sugerido do app: ${proposal.appConcept.appNameSuggestion}`,
        `Proposta de valor: ${proposal.appConcept.tagline}`,
        `Segmento: ${proposal.appConcept.commercialSegment}`,
        `Objetivo: ${proposal.appConcept.objective}`,
        `Público-alvo: ${proposal.appConcept.targetAudience}`,
        '',
        '## Paleta de Cores HEX',
        paletteLines,
        '',
        '## Tipografia',
        `- Display: ${proposal.visualIdentity.typography.displayFont}`,
        `- Corpo: ${proposal.visualIdentity.typography.bodyFont}`,
        `- Dados/Mono: ${proposal.visualIdentity.typography.monoFont}`,
        `- Justificativa: ${proposal.visualIdentity.typography.rationale}`,
        '',
        '## Direção de Arte 3D e Efeitos',
        proposal.visualIdentity.style3DAndEffects,
      ].join('\n'),
    },
    {
      id: 'mod-telas',
      moduleCode: 'Módulo 02',
      title: `Telas, Rotas e Fluxo (${proposal.screensArchitecture.length} telas)`,
      description: 'Especificação tela a tela com rotas, componentes, botões e animações.',
      content: [
        `# MÓDULO 02 — ARQUITETURA DAS TELAS (${proposal.appConcept.appNameSuggestion})`,
        '',
        screensContent,
      ].join('\n'),
    },
    {
      id: 'mod-funcionalidades',
      moduleCode: 'Módulo 03',
      title: 'Funcionalidades, Conversão e Integrações',
      description: 'Estratégia WhatsApp, redes sociais, integrações e oportunidades comerciais.',
      content: [
        `# MÓDULO 03 — FUNCIONALIDADES E INTEGRAÇÕES`,
        '',
        '## Estratégia WhatsApp',
        proposal.strategies.whatsappStrategy,
        '',
        '## Estratégia Redes Sociais',
        proposal.strategies.socialMediaStrategy,
        '',
        '## Integrações Recomendadas',
        ...proposal.strategies.recommendedIntegrations.map((i) => `- ${i}`),
        '',
        '## Oportunidades de Conversão',
        ...proposal.strategies.commercialOpportunities.map((o) => `- ${o}`),
      ].join('\n'),
    },
    {
      id: 'mod-dados-reais',
      moduleCode: 'Módulo 04',
      title: 'Dados Reais da Empresa (Sem Invenções)',
      description: 'Contatos, links verificados e pendências reais coletadas nos Módulos A–D.',
      content: [
        `# MÓDULO 04 — DADOS REAIS VERIFICADOS DA EMPRESA`,
        ...verifiedFactsLines.map((l) => `- ${l}`),
        '',
        '## Campos Pendentes / Não Encontrados (usar placeholder visível até preenchimento)',
        ...(dossier?.missingFields.length
          ? dossier.missingFields.map((m) => `- ${m}: Não encontrado`)
          : ['- Nenhum campo crítico pendente.']),
      ].join('\n'),
    },
  ];
}

export function FinalPromptView({
  promptText,
  businessName,
  proposal,
  dossier,
}: FinalPromptViewProps) {
  const [copiedFull, setCopiedFull] = useState(false);
  const [copiedModuleId, setCopiedModuleId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'modular' | 'full'>('full');

  const modularPrompts = useMemo(
    () => buildModularPrompts(proposal, dossier),
    [proposal, dossier]
  );

  const handleCopyFull = async () => {
    const ok = await copyTextWithFallback(promptText);
    if (ok) {
      setCopiedFull(true);
      setTimeout(() => setCopiedFull(false), 2500);
    }
  };

  const handleCopyModule = async (id: string, text: string) => {
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedModuleId(id);
      setTimeout(() => setCopiedModuleId(null), 2000);
    }
  };

  const handleDownload = () => {
    const slug = businessName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([promptText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prompt-construcao-${slug || 'empresa'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const charCount = promptText.length;
  const wordCount = promptText.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="space-y-5">
      <div className="vira-card-3d rounded-2xl border border-slate-800/80 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2 text-cyan-300">
              <Terminal className="h-4 w-4" />
              <span className="text-xs font-medium">
                Área 2 · Prompts de Construção (ChatGPT e Google AI Studio)
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">
              Prompts de Construção do Aplicativo
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Acesse o prompt único completo ou copie os blocos separados por módulo e funcionalidade para construir ou refinar etapas específicas.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-400 tabular-nums">
              <span>{wordCount} palavras</span>
              <span aria-hidden="true">·</span>
              <span>{charCount} caracteres</span>
              {modularPrompts.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{modularPrompts.length} módulos separados</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              Baixar .md
            </button>

            <button
              type="button"
              onClick={handleCopyFull}
              className="vira-button-3d inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-6 py-3 text-sm font-bold text-slate-950 transition-transform hover:brightness-105 whitespace-nowrap shrink-0"
            >
              {copiedFull ? (
                <>
                  <Check className="h-4 w-4" />
                  PROMPT COPIADO!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  COPIAR PROMPT COMPLETO
                </>
              )}
            </button>
          </div>
        </div>

        {modularPrompts.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
            <button
              type="button"
              onClick={() => setViewMode('full')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'full'
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              Prompt Único Completo
            </button>
            <button
              type="button"
              onClick={() => setViewMode('modular')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'modular'
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Prompts Separados por Módulos ({modularPrompts.length})
            </button>
          </div>
        )}
      </div>

      {viewMode === 'modular' && modularPrompts.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {modularPrompts.map((mod) => (
            <article
              key={mod.id}
              className="vira-card-3d flex flex-col justify-between rounded-2xl border border-slate-800/80 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      {mod.moduleCode}
                    </span>
                    <h3 className="mt-0.5 font-display text-base font-bold text-white">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">{mod.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyModule(mod.id, mod.content)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 whitespace-nowrap shrink-0"
                  >
                    {copiedModuleId === mod.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar Módulo
                      </>
                    )}
                  </button>
                </div>

                <pre className="mt-4 max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-800 bg-[#05080F] p-3.5 font-mono text-xs leading-relaxed text-slate-200">
                  {mod.content}
                </pre>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-[#05080F] p-4 sm:p-6 shadow-inner">
          <pre className="max-h-[70vh] overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200 sm:text-[13px]">
            {promptText}
          </pre>
        </div>
      )}
    </div>
  );
}
