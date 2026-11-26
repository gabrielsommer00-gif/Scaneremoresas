import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { ConsolidatedDossier, ProvenanceItem } from '../types/scanner';
import { CopyLinkButton, copyTextWithFallback } from './report/ReportPrimitives';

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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={item.value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 text-cyan-300 hover:underline"
                  >
                    <span className="truncate">{item.value}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                  <CopyLinkButton url={item.value} compact />
                </div>
              ) : (
                <p className="break-words leading-relaxed">{item.value}</p>
              )}
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span>Origem:</span>
                {item.sources.slice(0, 2).map((src, sIdx) => (
                  <span key={`${src}-${sIdx}`}>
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

export function formatRawDossierText(dossier: ConsolidatedDossier): string {
  const { company, confirmedFields, missingFields, divergences, sources, blockedSources } =
    dossier;
  const lines: string[] = [
    '============================================================',
    'VIRA SCANNER 3D — DADOS ORIGINAIS DA PESQUISA (SEM IA)',
    `Empresa: ${company.nomeComercial[0]?.value || dossier.moduleA.businessName}`,
    `Coletado em: ${new Date(dossier.generatedAt).toLocaleString('pt-BR')}`,
    '============================================================',
    '',
    '1. DADOS EMPRESARIAIS',
    `- Nome comercial: ${company.nomeComercial.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- Endereço: ${company.endereco.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- Telefones: ${company.telefones.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- WhatsApp: ${company.whatsapp.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- Horários: ${company.horariosFuncionamento.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- CNPJ: ${company.cnpj.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    ...(company.cnpjOficial
      ? [`- Razão Social (BrasilAPI): ${company.cnpjOficial.razaoSocial}`]
      : []),
    '',
    `2. INFORMAÇÕES ENCONTRADAS (${confirmedFields.length} campos confirmados)`,
    `- Produtos e Serviços: ${company.produtosEServicos.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- Avaliações: ${company.avaliacoesEComentarios.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- Diferenciais: ${company.diferenciaisComerciais.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    `- Posicionamento: ${company.posicionamentoComercial.map((i) => i.value).join(' | ') || 'Não encontrado'}`,
    '',
    `3. INFORMAÇÕES NÃO ENCONTRADAS (${missingFields.length})`,
    ...(missingFields.length > 0 ? missingFields.map((m) => `- ${m}`) : ['- Nenhuma']),
    '',
    '4. DADOS PENDENTES DE CONFIRMAÇÃO (DIVERGÊNCIAS E BLOQUEIOS)',
    ...(divergences.length > 0
      ? divergences.map((d) => `- Divergência em ${d.field}: ${d.note}`)
      : ['- Sem divergências registradas']),
    ...(blockedSources.length > 0
      ? blockedSources.map((b) => `- Acesso bloqueado: ${b.url} (${b.reason})`)
      : []),
    '',
    '5. LINKS DE ORIGEM E FONTES CONSULTADAS',
    ...sources.map(
      (s) => `- [${s.relevance} | ${s.status}] ${s.title || s.url} -> ${s.url}`
    ),
  ];

  return lines.join('\n');
}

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
  const [copiedRaw, setCopiedRaw] = useState(false);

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

  const originLinks = useMemo(() => {
    const list: Array<{ label: string; url: string }> = [];
    const seen = new Set<string>();
    const add = (label: string, url?: string) => {
      if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
      seen.add(url);
      list.push({ label, url });
    };
    add('Google Maps (Ficha Principal)', company.localizacao.mapsUrl || dossier.moduleA.canonicalUrl);
    company.siteOficial.forEach((s) => add('Site Oficial', s.value));
    company.instagram.forEach((s) => add('Instagram', s.value));
    company.facebook.forEach((s) => add('Facebook', s.value));
    company.whatsapp.forEach((s) => add('WhatsApp', s.value));
    if (company.cnpjOficial?.sourceUrl) {
      add('BrasilAPI CNPJ', company.cnpjOficial.sourceUrl);
    }
    return list;
  }, [company, dossier.moduleA.canonicalUrl]);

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

  const handleCopyRaw = async () => {
    const ok = await copyTextWithFallback(formatRawDossierText(dossier));
    if (ok) {
      setCopiedRaw(true);
      setTimeout(() => setCopiedRaw(false), 2200);
    }
  };

  const handleExportJson = () => {
    const rawName = company.nomeComercial[0]?.value || dossier.moduleA.businessName || 'empresa';
    const slug = rawName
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

  return (
    <div className="space-y-6">
      {/* Header Summary Bar */}
      <div className="vira-card-3d rounded-2xl border border-slate-800/80 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-medium text-cyan-300">
              Área 3 · Dados Originais da Pesquisa (Módulos A–D · Zero IA)
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">
              {company.nomeComercial[0]?.value || dossier.moduleA.businessName}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Registro fiel coletado diretamente das fontes públicas, sem interpretação ou complementação por inteligência artificial.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="tabular-nums text-emerald-300">
                {confirmedFields.length} campos confirmados
              </span>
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

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyRaw}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              {copiedRaw ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  Dados Copiados
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-cyan-300" />
                  Copiar Dados Originais
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              Exportar JSON
            </button>

            <button
              type="button"
              onClick={() => setShowSupplementForm((v) => !v)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-500/60 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-cyan-300" />
              {showSupplementForm ? 'Ocultar complementação' : 'Adicionar links ou dados'}
            </button>
          </div>
        </div>

        {/* Supplementary Public URLs / Manual Notes Fallback */}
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

      {/* 1. DADOS EMPRESARIAIS */}
      <section className="space-y-3">
        <div className="border-b border-slate-800/80 pb-2">
          <h3 className="font-display text-base font-bold text-white">
            1. Dados Empresariais
          </h3>
          <p className="text-xs text-slate-400">
            Identificação cadastral, contatos, endereço e localização verificada sem intervenção da IA.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ProvenanceFieldCard title="Nome Comercial" items={company.nomeComercial} />
          <ProvenanceFieldCard title="CNPJ" items={company.cnpj} />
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
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <a
                  href={company.localizacao.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:underline"
                >
                  Abrir no Google Maps <ExternalLink className="h-3 w-3" />
                </a>
                <CopyLinkButton url={company.localizacao.mapsUrl} compact />
              </div>
            )}
          </div>
        </div>

        {company.cnpjOficial && (
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <h4 className="text-sm font-semibold">
                  Dados Oficiais de Cadastro CNPJ (BrasilAPI Pública)
                </h4>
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
      </section>

      {/* 2. INFORMAÇÕES ENCONTRADAS */}
      <section className="space-y-3">
        <div className="border-b border-slate-800/80 pb-2">
          <h3 className="font-display text-base font-bold text-white">
            2. Informações Encontradas
          </h3>
          <p className="text-xs text-slate-400">
            Produtos, serviços, avaliações, diferenciais, fotografias e pistas visuais extraídos das páginas acessíveis.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <ProvenanceFieldCard title="Produtos e Serviços" items={company.produtosEServicos} />
          <ProvenanceFieldCard
            title="Avaliações e Comentários"
            items={company.avaliacoesEComentarios}
          />
          <ProvenanceFieldCard
            title="Diferenciais Comerciais"
            items={company.diferenciaisComerciais}
          />
          <ProvenanceFieldCard
            title="Posicionamento Comercial"
            items={company.posicionamentoComercial}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5 lg:col-span-5">
            <h4 className="text-sm font-semibold text-white">
              Pistas de Identidade Visual Extraídas
            </h4>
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
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5 lg:col-span-7">
            <h4 className="text-sm font-semibold text-white">
              Fotografias Públicas Coletadas ({company.fotografiasPublicas.length})
            </h4>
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
      </section>

      {/* 3. INFORMAÇÕES NÃO ENCONTRADAS & 4. DADOS PENDENTES DE CONFIRMAÇÃO */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5">
          <h3 className="font-display text-base font-bold text-white">
            3. Informações Não Encontradas ({missingFields.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Campos investigados pelos Módulos A–D sem evidência pública confirmada.
          </p>
          {missingFields.length > 0 ? (
            <ul className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-slate-300 sm:grid-cols-2">
              {missingFields.map((field) => (
                <li
                  key={field}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 font-medium"
                >
                  {field}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-emerald-300">
              Todos os 16 itens investigados tiveram ao menos um indício confirmado.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5">
          <div className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <h3 className="font-display text-base font-bold text-white">
              4. Dados Pendentes de Confirmação
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Divergências detectadas, fontes com classificação PROVÁVEL e páginas com restrição de acesso.
          </p>

          <div className="mt-3 space-y-3 text-xs">
            {divergences.length > 0 && (
              <div>
                <p className="font-semibold text-amber-200">
                  Divergências ({divergences.length})
                </p>
                <ul className="mt-1.5 space-y-2">
                  {divergences.map((div, idx) => (
                    <li key={idx} className="rounded-lg border border-amber-500/20 bg-slate-950/50 p-2.5">
                      <span className="font-semibold text-amber-300">{div.field}:</span>{' '}
                      <span className="text-slate-300">{div.note}</span>
                      <ul className="mt-1 space-y-0.5 text-slate-200">
                        {div.values.map((v, vi) => (
                          <li key={vi}>
                            • {v.value} <span className="text-slate-500">({v.source})</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {probableSources.length > 0 && (
              <div>
                <p className="font-semibold text-amber-200">
                  Fontes Prováveis Aguardando Validação ({probableSources.length})
                </p>
                <ul className="mt-1 space-y-1 text-slate-300">
                  {probableSources.slice(0, 5).map((ps) => (
                    <li key={ps.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{ps.title || ps.url}</span>
                      <CopyLinkButton url={ps.url} compact />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {blockedSources.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Fontes com Acesso Restrito ({blockedSources.length})</span>
                </div>
                <ul className="mt-1 space-y-1 text-slate-400">
                  {blockedSources.slice(0, 5).map((blk, idx) => (
                    <li key={idx}>
                      <span className="font-medium text-slate-200 break-all">{blk.url}</span> —{' '}
                      <span>{blk.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {divergences.length === 0 &&
              probableSources.length === 0 &&
              blockedSources.length === 0 && (
                <p className="text-slate-400">
                  Nenhuma divergência, fonte provável ou bloqueio crítico pendente de confirmação.
                </p>
              )}
          </div>
        </section>
      </div>

      {/* 5. LINKS DE ORIGEM */}
      <section className="space-y-3">
        <div className="border-b border-slate-800/80 pb-2">
          <h3 className="font-display text-base font-bold text-white">
            5. Links de Origem e Presença Digital Confirmada
          </h3>
          <p className="text-xs text-slate-400">
            Canais diretos encontrados nas fontes sem suposições de IA.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <ProvenanceFieldCard title="Site Oficial" items={company.siteOficial} isUrl />
          <ProvenanceFieldCard title="Instagram" items={company.instagram} isUrl />
          <ProvenanceFieldCard title="Facebook" items={company.facebook} isUrl />
          <ProvenanceFieldCard title="Outras Páginas" items={company.outrasPaginas} />
        </div>

        {originLinks.length > 0 && (
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
            <h4 className="text-xs font-semibold text-slate-300">
              Atalhos de Links Verificados ({originLinks.length})
            </h4>
            <ul className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-2">
              {originLinks.map((lnk) => (
                <li
                  key={lnk.url}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] text-slate-500">{lnk.label}</span>
                    <a
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1 text-cyan-300 hover:underline"
                    >
                      <span className="truncate">{lnk.url}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <CopyLinkButton url={lnk.url} compact />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 6. FONTES CONSULTADAS */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              6. Fontes Consultadas ({sources.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Fontes confirmadas e descartadas são mantidas separadas; somente fontes CONFIRMADAS preenchem os dados empresariais.
            </p>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filtrar fontes por relevância"
          >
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
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-medium">Fonte Consultada / Link</th>
                <th className="py-2 pr-3 font-medium">Conteúdo Encontrado</th>
                <th className="py-2 pr-3 font-medium">Relação com a Empresa</th>
                <th className="py-2 pr-3 font-medium">Informações Extraídas</th>
                <th className="py-2 pr-3 font-medium text-right">Status</th>
                <th className="py-2 text-right font-medium">Copiar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredSources.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-500">
                    Nenhuma fonte classificada nesta categoria para esta pesquisa.
                  </td>
                </tr>
              ) : (
                filteredSources.map((src) => {
                  const safeHref = /^https?:\/\//i.test(src.url);
                  return (
                    <tr key={src.id} className="align-top hover:bg-slate-800/30">
                      <td className="py-3 pr-3 max-w-[230px]">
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
                      <td className="py-3 pr-3 max-w-[210px] text-slate-300">
                        <p className="line-clamp-3 leading-relaxed">
                          {src.snippet || src.reason || '—'}
                        </p>
                      </td>
                      <td className="py-3 pr-3 max-w-[190px]">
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
                      <td className="py-3 pr-3 max-w-[190px] text-[11px] text-slate-300">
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
                      <td className="py-3 pr-3 text-right whitespace-nowrap">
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
                      <td className="py-3 text-right">
                        <CopyLinkButton url={src.url} compact />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
