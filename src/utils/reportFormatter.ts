import {
  ArchitecturalProposal,
  ConsolidatedDossier,
  ReportSection,
  SourceRecord,
} from '../types/scanner';

export type InfoStatus =
  | 'CONFIRMADO'
  | 'PROVAVEL'
  | 'PROPOSTA'
  | 'PENDENTE'
  | 'NAO_ENCONTRADO';

export type MissingFieldStatus =
  | 'Não encontrado'
  | 'Aguardando confirmação'
  | 'Acesso bloqueado'
  | 'Não aplicável';

export interface MissingFieldEntry {
  field: string;
  status: MissingFieldStatus;
  detail: string;
}

export interface StructuredProseItem {
  label?: string;
  text: string;
}

export interface ChapterMeta {
  number: number;
  code: string;
  title: string;
  shortTitle: string;
  anchorId: string;
  nature: 'Fatos & Fontes' | 'Misto (Fatos + IA)' | 'Proposta Arquitetônica';
}

export const REPORT_CHAPTERS: ChapterMeta[] = [
  {
    number: 1,
    code: '01',
    title: 'Identificação da Empresa',
    shortTitle: 'Identificação',
    anchorId: 'capitulo-01',
    nature: 'Fatos & Fontes',
  },
  {
    number: 2,
    code: '02',
    title: 'Informações Comerciais',
    shortTitle: 'Comercial',
    anchorId: 'capitulo-02',
    nature: 'Fatos & Fontes',
  },
  {
    number: 3,
    code: '03',
    title: 'Produtos e Serviços',
    shortTitle: 'Produtos',
    anchorId: 'capitulo-03',
    nature: 'Misto (Fatos + IA)',
  },
  {
    number: 4,
    code: '04',
    title: 'Presença Digital',
    shortTitle: 'Presença Digital',
    anchorId: 'capitulo-04',
    nature: 'Fatos & Fontes',
  },
  {
    number: 5,
    code: '05',
    title: 'Pesquisa e Fontes Consultadas',
    shortTitle: 'Fontes',
    anchorId: 'capitulo-05',
    nature: 'Fatos & Fontes',
  },
  {
    number: 6,
    code: '06',
    title: 'Informações Não Encontradas',
    shortTitle: 'Pendências',
    anchorId: 'capitulo-06',
    nature: 'Fatos & Fontes',
  },
  {
    number: 7,
    code: '07',
    title: 'Análise Comercial e Posicionamento',
    shortTitle: 'Análise',
    anchorId: 'capitulo-07',
    nature: 'Misto (Fatos + IA)',
  },
  {
    number: 8,
    code: '08',
    title: 'Identidade Visual',
    shortTitle: 'Identidade Visual',
    anchorId: 'capitulo-08',
    nature: 'Misto (Fatos + IA)',
  },
  {
    number: 9,
    code: '09',
    title: 'Conceito do Aplicativo',
    shortTitle: 'Conceito do App',
    anchorId: 'capitulo-09',
    nature: 'Proposta Arquitetônica',
  },
  {
    number: 10,
    code: '10',
    title: 'Arquitetura Completa das Telas',
    shortTitle: 'Telas do App',
    anchorId: 'capitulo-10',
    nature: 'Proposta Arquitetônica',
  },
  {
    number: 11,
    code: '11',
    title: 'Estratégia de Conversão',
    shortTitle: 'Conversão',
    anchorId: 'capitulo-11',
    nature: 'Proposta Arquitetônica',
  },
  {
    number: 12,
    code: '12',
    title: 'Integrações Recomendadas',
    shortTitle: 'Integrações',
    anchorId: 'capitulo-12',
    nature: 'Misto (Fatos + IA)',
  },
  {
    number: 13,
    code: '13',
    title: 'Experiência do Usuário e Design',
    shortTitle: 'UX & Design',
    anchorId: 'capitulo-13',
    nature: 'Proposta Arquitetônica',
  },
  {
    number: 14,
    code: '14',
    title: 'Arquitetura Técnica',
    shortTitle: 'Técnica',
    anchorId: 'capitulo-14',
    nature: 'Proposta Arquitetônica',
  },
  {
    number: 15,
    code: '15',
    title: 'Recomendações e Plano de Implementação',
    shortTitle: 'Plano Final',
    anchorId: 'capitulo-15',
    nature: 'Misto (Fatos + IA)',
  },
];

export function isSafeHttpUrl(url: string | undefined | null): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

export function getHostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export function findReportSection(
  proposal: ArchitecturalProposal,
  sectionNumber: number
): ReportSection | undefined {
  return proposal.reportSections.find((s) => s.number === sectionNumber);
}

/**
 * Breaks dense AI prose into clean, readable items/paragraphs without losing any content.
 */
export function structureProseBlocks(rawText: string | undefined | null): StructuredProseItem[] {
  if (!rawText || !rawText.trim()) return [];

  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const rawSegments = normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const items: StructuredProseItem[] = [];

  for (const segment of rawSegments) {
    // Strip markdown bullet prefixes cleanly
    const cleaned = segment.replace(/^([-*•]|\d+[.)])\s+/, '').trim();
    if (!cleaned) continue;

    // If single segment is very long (> 260 chars), split at sentence boundaries into ~2-sentence chunks
    if (cleaned.length > 260) {
      const sentences = cleaned.match(/[^.!?]+[.!?]+(?:\s+|$)/g) || [cleaned];
      let chunk = '';
      for (const sentence of sentences) {
        if ((chunk + sentence).length > 260 && chunk.trim()) {
          items.push(parseLabeledSegment(chunk.trim()));
          chunk = sentence;
        } else {
          chunk += sentence;
        }
      }
      if (chunk.trim()) {
        items.push(parseLabeledSegment(chunk.trim()));
      }
    } else {
      items.push(parseLabeledSegment(cleaned));
    }
  }

  return items;
}

function parseLabeledSegment(text: string): StructuredProseItem {
  const boldMatch = text.match(/^\*\*([^*]{2,60})\*\*:\s*(.+)$/);
  if (boldMatch) {
    return { label: boldMatch[1].trim(), text: boldMatch[2].trim() };
  }
  const colonMatch = text.match(/^([A-ZÁÀÂÃÉÊÍÓÔÕÚÇ][^:]{2,48}):\s+(.{10,})$/);
  if (colonMatch && !/^https?$/i.test(colonMatch[1])) {
    return { label: colonMatch[1].trim(), text: colonMatch[2].trim() };
  }
  return { text: text.replace(/\*\*/g, '') };
}

/**
 * Splits prose into individual sentences/clauses so categorized sections can route relevant points cleanly.
 */
export function extractSentencesAndBullets(texts: Array<string | undefined>): string[] {
  const result: string[] = [];
  for (const t of texts) {
    if (!t || !t.trim()) continue;
    const lines = t
      .replace(/\r\n/g, '\n')
      .split(/\n+/)
      .map((l) => l.replace(/^([-*•]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim())
      .filter(Boolean);

    for (const line of lines) {
      if (line.length > 200) {
        const sentences = line.match(/[^.!?]+[.!?]+/g);
        if (sentences && sentences.length > 1) {
          for (const s of sentences) {
            const trimmed = s.trim();
            if (trimmed) result.push(trimmed);
          }
          continue;
        }
      }
      result.push(line);
    }
  }
  return Array.from(new Set(result));
}

export function routePointsToCategories<K extends string>(
  points: string[],
  categories: Array<{ key: K; keywords: RegExp }>
): { grouped: Record<K, string[]>; remaining: string[] } {
  const grouped = {} as Record<K, string[]>;
  for (const cat of categories) {
    grouped[cat.key] = [];
  }
  const remaining: string[] = [];

  for (const point of points) {
    const matched = categories.find((cat) => cat.keywords.test(point));
    if (matched) {
      grouped[matched.key].push(point);
    } else {
      remaining.push(point);
    }
  }

  return { grouped, remaining };
}

/**
 * Extracts verified emails, social platforms, and price clues directly from extracted pages without modifying Modules A–D.
 */
export function extractDossierDerivedDetails(dossier?: ConsolidatedDossier | null) {
  if (!dossier) {
    return {
      emails: [] as Array<{ value: string; source: string }>,
      otherSocials: [] as Array<{ platform: string; url: string; source: string }>,
      descriptions: [] as Array<{ title: string; description: string; url: string }>,
      detectedPrices: [] as Array<{ text: string; source: string }>,
      publicLinks: [] as Array<{ label: string; url: string; relevance: string }>,
    };
  }

  const emailMap = new Map<string, string>();
  if (dossier.company.cnpjOficial?.email) {
    emailMap.set(
      dossier.company.cnpjOficial.email.toLowerCase(),
      dossier.company.cnpjOficial.sourceUrl || 'BrasilAPI CNPJ'
    );
  }
  for (const page of dossier.moduleC.extractedPages) {
    if (page.relevance === 'CONFIRMADO' || page.relevance === 'PROVAVEL') {
      for (const email of page.emails || []) {
        if (email && !emailMap.has(email.toLowerCase())) {
          emailMap.set(email.toLowerCase(), page.url);
        }
      }
    }
  }

  const otherSocials: Array<{ platform: string; url: string; source: string }> = [];
  const seenSocial = new Set<string>();
  for (const page of dossier.moduleC.extractedPages) {
    if (page.relevance !== 'CONFIRMADO' && page.relevance !== 'PROVAVEL') continue;
    const socialGroups: Array<[string, string[]]> = [
      ['TikTok', page.socialLinks?.tiktok || []],
      ['LinkedIn', page.socialLinks?.linkedin || []],
      ['YouTube', page.socialLinks?.youtube || []],
    ];
    for (const [platform, urls] of socialGroups) {
      for (const u of urls) {
        if (u && !seenSocial.has(u)) {
          seenSocial.add(u);
          otherSocials.push({ platform, url: u, source: page.url });
        }
      }
    }
  }

  const descriptions = dossier.moduleC.extractedPages
    .filter(
      (p) =>
        p.status === 'accessible' &&
        (p.relevance === 'CONFIRMADO' || p.relevance === 'PROVAVEL') &&
        p.description?.trim()
    )
    .map((p) => ({
      title: p.title || getHostnameLabel(p.url),
      description: p.description.trim(),
      url: p.url,
    }));

  const priceRegex = /(?:R\$\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?)/gi;
  const detectedPrices: Array<{ text: string; source: string }> = [];
  const seenPrice = new Set<string>();

  for (const item of dossier.company.produtosEServicos) {
    if (priceRegex.test(item.value)) {
      const key = item.value.trim();
      if (!seenPrice.has(key)) {
        seenPrice.add(key);
        detectedPrices.push({ text: key, source: item.sources[0] || item.engine });
      }
    }
  }

  for (const page of dossier.moduleC.extractedPages) {
    if (page.relevance === 'CONFIRMADO' && page.textExcerpt) {
      const matches = page.textExcerpt.match(priceRegex);
      if (matches) {
        for (const m of matches.slice(0, 6)) {
          if (!seenPrice.has(m)) {
            seenPrice.add(m);
            detectedPrices.push({ text: m, source: page.url });
          }
        }
      }
    }
  }

  const publicLinksMap = new Map<string, { label: string; url: string; relevance: string }>();
  const addLink = (url: string, label: string, relevance: string) => {
    if (!isSafeHttpUrl(url)) return;
    if (!publicLinksMap.has(url)) {
      publicLinksMap.set(url, { label, url, relevance });
    }
  };

  if (isSafeHttpUrl(dossier.moduleA.canonicalUrl)) {
    addLink(dossier.moduleA.canonicalUrl, 'Google Maps (Ficha Principal)', 'CONFIRMADO');
  }
  for (const item of dossier.company.siteOficial) {
    addLink(item.value, 'Site Oficial', 'CONFIRMADO');
  }
  for (const item of dossier.company.instagram) {
    addLink(item.value, 'Instagram', 'CONFIRMADO');
  }
  for (const item of dossier.company.facebook) {
    addLink(item.value, 'Facebook', 'CONFIRMADO');
  }
  for (const item of dossier.company.whatsapp) {
    addLink(item.value, 'WhatsApp', 'CONFIRMADO');
  }
  for (const item of dossier.company.outrasPaginas) {
    addLink(item.value, 'Página Relacionada', 'CONFIRMADO');
  }
  for (const src of dossier.sources) {
    if (src.relevance === 'CONFIRMADO' || src.relevance === 'PROVAVEL') {
      addLink(src.url, src.title || getHostnameLabel(src.url), src.relevance);
    }
  }

  return {
    emails: Array.from(emailMap.entries()).map(([value, source]) => ({ value, source })),
    otherSocials,
    descriptions,
    detectedPrices,
    publicLinks: Array.from(publicLinksMap.values()),
  };
}

/**
 * Builds the organized Chapter 06 checklist with explicit statuses:
 * Não encontrado | Aguardando confirmação | Acesso bloqueado | Não aplicável
 */
export function buildMissingFieldsChecklist(
  dossier?: ConsolidatedDossier | null,
  proposal?: ArchitecturalProposal
): MissingFieldEntry[] {
  if (!dossier) {
    const sec6 = proposal ? findReportSection(proposal, 6) : undefined;
    if (!sec6) return [];
    const lines = extractSentencesAndBullets([sec6.proposedArchitecture, ...sec6.highlights]);
    return lines.map((line) => ({
      field: line,
      status: 'Não encontrado' as MissingFieldStatus,
      detail: 'Identificado na síntese do Módulo E.',
    }));
  }

  const { company, blockedSources, divergences, sources } = dossier;
  const derived = extractDossierDerivedDetails(dossier);
  const probableSources = sources.filter((s) => s.relevance === 'PROVAVEL');

  const isBlockedDomain = (domainHint: RegExp) =>
    blockedSources.some((b) => domainHint.test(b.url));

  const hasDivergence = (fieldHint: RegExp) =>
    divergences.some((d) => fieldHint.test(d.field));

  const checklist: MissingFieldEntry[] = [];

  if (!company.cnpjOficial?.razaoSocial) {
    checklist.push({
      field: 'Razão Social',
      status: company.cnpj.length > 0 ? 'Aguardando confirmação' : 'Não encontrado',
      detail:
        company.cnpj.length > 0
          ? 'CNPJ identificado, aguardando retorno completo da base cadastral.'
          : 'Nenhum CNPJ ou contrato social público encontrado para consultar a razão social.',
    });
  }

  if (company.cnpj.length === 0 && !company.cnpjOficial) {
    checklist.push({
      field: 'CNPJ',
      status: 'Não encontrado',
      detail: 'Não localizado em páginas públicas ou resultados de busca.',
    });
  }

  if (company.endereco.length === 0 && !dossier.moduleA.addressHint) {
    checklist.push({
      field: 'Endereço completo',
      status: hasDivergence(/endere[cç]o/i) ? 'Aguardando confirmação' : 'Não encontrado',
      detail: 'Endereço físico não confirmado nas fontes acessíveis.',
    });
  } else if (hasDivergence(/endere[cç]o/i)) {
    checklist.push({
      field: 'Endereço completo',
      status: 'Aguardando confirmação',
      detail: 'Foram detectados endereços divergentes entre fontes; validar o oficial.',
    });
  }

  if (company.telefones.length === 0 && !company.cnpjOficial?.telefone) {
    checklist.push({
      field: 'Telefone comercial',
      status: hasDivergence(/telefone/i) ? 'Aguardando confirmação' : 'Não encontrado',
      detail: 'Nenhum número de telefone fixo ou celular confirmado nas fontes.',
    });
  }

  if (company.whatsapp.length === 0) {
    checklist.push({
      field: 'WhatsApp oficial (link direto)',
      status: company.telefones.length > 0 ? 'Aguardando confirmação' : 'Não encontrado',
      detail:
        company.telefones.length > 0
          ? 'Há telefone listado, mas sem link wa.me/WhatsApp explicitamente confirmado.'
          : 'Link ou número oficial de WhatsApp não encontrado.',
    });
  }

  if (derived.emails.length === 0) {
    checklist.push({
      field: 'E-mail comercial',
      status: 'Não encontrado',
      detail: 'Nenhum endereço de e-mail corporativo publicado nas páginas lidas.',
    });
  }

  if (company.horariosFuncionamento.length === 0) {
    checklist.push({
      field: 'Horários de funcionamento',
      status: isBlockedDomain(/google\.com\/maps/i) ? 'Acesso bloqueado' : 'Não encontrado',
      detail: isBlockedDomain(/google\.com\/maps/i)
        ? 'Ficha detalhada do Google Maps teve restrição de leitura automática.'
        : 'Grade de horários não encontrada nas fontes consultadas.',
    });
  }

  if (company.siteOficial.length === 0) {
    const blockedSite = blockedSources.find(
      (b) => !/instagram|facebook|google/i.test(b.url)
    );
    checklist.push({
      field: 'Site oficial',
      status: blockedSite
        ? 'Acesso bloqueado'
        : probableSources.length > 0
        ? 'Aguardando confirmação'
        : 'Não encontrado',
      detail: blockedSite
        ? `Acesso bloqueado ao tentar ler ${blockedSite.url} (${blockedSite.reason}).`
        : 'Domínio próprio oficial não confirmado.',
    });
  }

  if (company.instagram.length === 0) {
    checklist.push({
      field: 'Perfil do Instagram',
      status: isBlockedDomain(/instagram\.com/i) ? 'Acesso bloqueado' : 'Não encontrado',
      detail: isBlockedDomain(/instagram\.com/i)
        ? 'Instagram bloqueou a leitura direta da página.'
        : 'Perfil oficial do Instagram não confirmado.',
    });
  }

  if (company.facebook.length === 0) {
    checklist.push({
      field: 'Página do Facebook',
      status: isBlockedDomain(/facebook\.com|fb\.com/i) ? 'Acesso bloqueado' : 'Não encontrado',
      detail: isBlockedDomain(/facebook\.com|fb\.com/i)
        ? 'Facebook restringiu a extração automática.'
        : 'Página oficial do Facebook não confirmada.',
    });
  }

  if (company.produtosEServicos.length === 0) {
    checklist.push({
      field: 'Catálogo de produtos e serviços',
      status: blockedSources.length > 0 ? 'Acesso bloqueado' : 'Não encontrado',
      detail: 'Lista detalhada de itens/serviços não foi exposta em páginas acessíveis.',
    });
  }

  if (derived.detectedPrices.length === 0) {
    checklist.push({
      field: 'Tabela de preços / valores',
      status: 'Não encontrado',
      detail: 'Nenhum valor em R$ foi divulgado publicamente nas fontes consultadas.',
    });
  }

  if (company.fotografiasPublicas.length === 0 && !dossier.moduleA.ogImage) {
    checklist.push({
      field: 'Fotografias públicas do negócio',
      status: blockedSources.length > 0 ? 'Acesso bloqueado' : 'Não encontrado',
      detail: 'Nenhuma imagem pública válida pôde ser extraída das fontes.',
    });
  }

  if (company.identidadeVisualClues.coresDetectadas.length === 0) {
    checklist.push({
      field: 'Cores e identidade visual oficial (CSS/Marca)',
      status: company.siteOficial.length === 0 ? 'Não aplicável' : 'Não encontrado',
      detail:
        company.siteOficial.length === 0
          ? 'Sem site oficial acessível para extração de tokens CSS da marca.'
          : 'Site oficial não expôs meta theme-color ou variáveis de cor detectáveis.',
    });
  }

  // Ensure any remaining raw missingFields from Module D are also represented
  for (const mf of dossier.missingFields) {
    const alreadyCovered = checklist.some((item) =>
      item.field.toLowerCase().includes(mf.toLowerCase().slice(0, 6))
    );
    if (!alreadyCovered) {
      checklist.push({
        field: mf,
        status: 'Não encontrado',
        detail: 'Sinalizado como ausente na consolidação dos Módulos A–D.',
      });
    }
  }

  return checklist;
}

/**
 * Formats a single chapter (01..15) as clean structured Markdown/plain text for "COPIAR SEÇÃO".
 */
export function formatChapterText(
  chapterNumber: number,
  proposal: ArchitecturalProposal,
  dossier?: ConsolidatedDossier | null
): string {
  const meta = REPORT_CHAPTERS.find((c) => c.number === chapterNumber);
  const header = `============================================================\n${meta?.code ?? String(chapterNumber).padStart(2, '0')} — ${(meta?.title ?? '').toUpperCase()}\n============================================================`;

  const derived = extractDossierDerivedDetails(dossier);
  const missingChecklist = buildMissingFieldsChecklist(dossier, proposal);

  const lines: string[] = [header, ''];

  const appendSectionData = (secNum: number, heading: string) => {
    const sec = findReportSection(proposal, secNum);
    if (!sec) return;
    if (sec.confirmedFacts.length > 0) {
      lines.push(`[CONFIRMADO] Fatos confirmados (${heading}):`);
      sec.confirmedFacts.forEach((f) => lines.push(`  - ${f}`));
      lines.push('');
    }
    if (sec.proposedArchitecture?.trim()) {
      lines.push(`[PROPOSTA] Análise / Diretriz (${heading}):`);
      structureProseBlocks(sec.proposedArchitecture).forEach((item) => {
        lines.push(item.label ? `  - ${item.label}: ${item.text}` : `  - ${item.text}`);
      });
      lines.push('');
    }
    if (sec.highlights.length > 0) {
      lines.push(`Destaques:`);
      sec.highlights.forEach((h) => lines.push(`  * ${h}`));
      lines.push('');
    }
  };

  switch (chapterNumber) {
    case 1: {
      const c = dossier?.company;
      lines.push(`- Nome comercial: ${c?.nomeComercial[0]?.value || dossier?.moduleA.businessName || proposal.appConcept.appNameSuggestion} [${c?.nomeComercial.length ? 'CONFIRMADO' : 'PROVÁVEL'}]`);
      lines.push(`- Razão social: ${c?.cnpjOficial?.razaoSocial || 'Não encontrado'} [${c?.cnpjOficial?.razaoSocial ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      lines.push(`- Segmento: ${c?.cnpjOficial?.atividadePrincipal || dossier?.moduleA.categoryHint || proposal.appConcept.commercialSegment} [${c?.cnpjOficial?.atividadePrincipal || dossier?.moduleA.categoryHint ? 'CONFIRMADO' : 'PROPOSTA'}]`);
      lines.push(`- CNPJ: ${c?.cnpjOficial?.cnpj || c?.cnpj[0]?.value || 'Não encontrado'} [${c?.cnpjOficial || c?.cnpj.length ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      if (dossier?.moduleA) {
        lines.push(`- URL canônica / Identificador Maps: ${dossier.moduleA.canonicalUrl}`);
        lines.push(`- Origem da identificação: ${dossier.moduleA.mapsNote || dossier.moduleA.detectedFormat || 'Google Maps'}`);
      }
      lines.push('');
      appendSectionData(1, 'Identificação');
      break;
    }

    case 2: {
      const c = dossier?.company;
      lines.push(`- Endereço: ${c?.endereco.map((i) => i.value).join(' | ') || dossier?.moduleA.addressHint || 'Não encontrado'} [${c?.endereco.length ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      lines.push(`- Telefone: ${c?.telefones.map((i) => i.value).join(' | ') || c?.cnpjOficial?.telefone || 'Não encontrado'} [${c?.telefones.length || c?.cnpjOficial?.telefone ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      lines.push(`- WhatsApp: ${c?.whatsapp.map((i) => i.value).join(' | ') || 'Não encontrado'} [${c?.whatsapp.length ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      lines.push(`- E-mail: ${derived.emails.map((e) => e.value).join(' | ') || 'Não encontrado'} [${derived.emails.length ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      lines.push(`- Horários de funcionamento: ${c?.horariosFuncionamento.map((i) => i.value).join(' | ') || 'Não encontrado'} [${c?.horariosFuncionamento.length ? 'CONFIRMADO' : 'NÃO ENCONTRADO'}]`);
      if (c?.localizacao.coordinates) {
        lines.push(`- Coordenadas: ${c.localizacao.coordinates.lat}, ${c.localizacao.coordinates.lng} [CONFIRMADO]`);
      }
      if (c?.localizacao.mapsUrl) {
        lines.push(`- Link Google Maps: ${c.localizacao.mapsUrl}`);
      }
      lines.push('');
      appendSectionData(2, 'Informações Comerciais');
      break;
    }

    case 3: {
      const c = dossier?.company;
      lines.push(`SUBSEÇÃO A — DADOS CONFIRMADOS NAS FONTES [CONFIRMADO]`);
      if (c?.produtosEServicos.length) {
        c.produtosEServicos.forEach((p) => lines.push(`  - ${p.value} (Fonte: ${p.sources[0] || p.engine})`));
      } else {
        lines.push(`  - Produtos/serviços: NÃO ENCONTRADO nas páginas acessíveis.`);
      }
      if (derived.detectedPrices.length) {
        lines.push(`  Preços detectados:`);
        derived.detectedPrices.forEach((pr) => lines.push(`  - ${pr.text} (${pr.source})`));
      } else {
        lines.push(`  - Preços: NÃO ENCONTRADO.`);
      }
      if (c?.fotografiasPublicas.length) {
        lines.push(`  Fotografias relacionadas (${c.fotografiasPublicas.length}):`);
        c.fotografiasPublicas.slice(0, 8).forEach((ph) => lines.push(`  - ${ph.value}`));
      }
      lines.push('');
      lines.push(`SUBSEÇÃO B — CATEGORIAS E ESTRUTURA SUGERIDAS PELA IA [PROPOSTA]`);
      appendSectionData(3, 'Produtos e Serviços');
      break;
    }

    case 4: {
      const c = dossier?.company;
      lines.push(`- Google Maps: ${c?.localizacao.mapsUrl || dossier?.moduleA.canonicalUrl || 'Não encontrado'}`);
      lines.push(`- Site Oficial: ${c?.siteOficial.map((i) => i.value).join(' | ') || 'Não encontrado'}`);
      lines.push(`- Instagram: ${c?.instagram.map((i) => i.value).join(' | ') || 'Não encontrado'}`);
      lines.push(`- Facebook: ${c?.facebook.map((i) => i.value).join(' | ') || 'Não encontrado'}`);
      if (derived.otherSocials.length) {
        derived.otherSocials.forEach((s) => lines.push(`- ${s.platform}: ${s.url}`));
      }
      if (c?.outrasPaginas.length) {
        c.outrasPaginas.forEach((p) => lines.push(`- Outra plataforma: ${p.value}`));
      }
      if (derived.publicLinks.length) {
        lines.push('');
        lines.push('Links públicos relacionados:');
        derived.publicLinks.forEach((l) => lines.push(`  - [${l.relevance}] ${l.label}: ${l.url}`));
      }
      lines.push('');
      appendSectionData(4, 'Presença Digital');
      break;
    }

    case 5: {
      if (dossier) {
        lines.push(`Mecanismos utilizados:`);
        dossier.moduleB.engineStatuses.forEach((eng) => {
          lines.push(`  - ${eng.label}: ${eng.status} (${eng.itemsFound} itens) — ${eng.detail}`);
        });
        lines.push('');
        if (dossier.moduleB.queriesExecuted.length) {
          lines.push(`Consultas realizadas:`);
          dossier.moduleB.queriesExecuted.forEach((q) => lines.push(`  - ${q}`));
          lines.push('');
        }
        const validSources = dossier.sources.filter(
          (s) => s.relevance === 'CONFIRMADO' || s.relevance === 'PROVAVEL'
        );
        lines.push(`Fontes encontradas (${validSources.length}):`);
        validSources.forEach((s: SourceRecord) => {
          lines.push(`  - [${s.relevance} | ${s.status}] ${s.title || s.url}`);
          lines.push(`    Link: ${s.url}`);
          lines.push(`    Motivo: ${s.relevanceReason}`);
        });
        lines.push('');
        const discarded = dossier.sources.filter(
          (s) => s.relevance === 'DESCARTADO' || s.relevance === 'NAO_RELACIONADO'
        );
        if (discarded.length) {
          lines.push(`Resultados descartados (${discarded.length}):`);
          discarded.forEach((s) => {
            lines.push(`  - [DESCARTADO] ${s.title || s.url} — ${s.url}`);
            lines.push(`    Motivo: ${s.relevanceReason}`);
          });
          lines.push('');
        }
      }
      appendSectionData(5, 'Pesquisa e Fontes');
      break;
    }

    case 6: {
      lines.push(`Lista organizada de dados pendentes / ausentes:`);
      missingChecklist.forEach((item) => {
        lines.push(`  - ${item.field} [${item.status.toUpperCase()}]: ${item.detail}`);
      });
      lines.push('');
      appendSectionData(6, 'Informações Não Encontradas');
      break;
    }

    case 7: {
      const c = dossier?.company;
      lines.push(`Segmento: ${proposal.appConcept.commercialSegment}`);
      lines.push(`Público-alvo [PROPOSTA]: ${proposal.appConcept.targetAudience}`);
      if (c?.posicionamentoComercial.length) {
        lines.push(`Posicionamento identificado [CONFIRMADO]:`);
        c.posicionamentoComercial.forEach((p) => lines.push(`  - ${p.value}`));
      }
      if (c?.diferenciaisComerciais.length) {
        lines.push(`Diferenciais confirmados [CONFIRMADO]:`);
        c.diferenciaisComerciais.forEach((d) => lines.push(`  - ${d.value}`));
      }
      if (proposal.strategies.commercialOpportunities.length) {
        lines.push(`Oportunidades comerciais [PROPOSTA]:`);
        proposal.strategies.commercialOpportunities.forEach((op) => lines.push(`  - ${op}`));
      }
      lines.push('');
      appendSectionData(7, 'Análise Comercial');
      break;
    }

    case 8: {
      if (dossier?.company.identidadeVisualClues.coresDetectadas.length) {
        lines.push(`Referências visuais extraídas [CONFIRMADO]:`);
        lines.push(`  - Cores CSS detectadas: ${dossier.company.identidadeVisualClues.coresDetectadas.join(', ')}`);
        lines.push('');
      }
      lines.push(`Paleta de cores proposta [PROPOSTA]:`);
      proposal.visualIdentity.palette.forEach((sw) => {
        lines.push(`  - ${sw.role}: ${sw.hex} — ${sw.rationale}`);
      });
      lines.push('');
      lines.push(`Tipografia [PROPOSTA]:`);
      lines.push(`  - Display: ${proposal.visualIdentity.typography.displayFont}`);
      lines.push(`  - Corpo: ${proposal.visualIdentity.typography.bodyFont}`);
      lines.push(`  - Dados / Monospace: ${proposal.visualIdentity.typography.monoFont}`);
      lines.push(`  - Justificativa: ${proposal.visualIdentity.typography.rationale}`);
      lines.push('');
      lines.push(`Direção de arte e efeitos 3D [PROPOSTA]:`);
      lines.push(`  ${proposal.visualIdentity.style3DAndEffects}`);
      lines.push('');
      appendSectionData(9, 'Identidade Visual Proposta');
      appendSectionData(14, 'Direção de Arte');
      break;
    }

    case 9: {
      lines.push(`- Nome proposto [PROPOSTA]: ${proposal.appConcept.appNameSuggestion}`);
      lines.push(`- Proposta de valor [PROPOSTA]: ${proposal.appConcept.tagline}`);
      lines.push(`- Objetivo [PROPOSTA]: ${proposal.appConcept.objective}`);
      lines.push(`- Público-alvo [PROPOSTA]: ${proposal.appConcept.targetAudience}`);
      lines.push(`- Segmento [PROPOSTA]: ${proposal.appConcept.commercialSegment}`);
      lines.push('');
      appendSectionData(8, 'Conceito do Aplicativo');
      break;
    }

    case 10: {
      proposal.screensArchitecture.forEach((scr, idx) => {
        lines.push(`--- 10.${idx + 1} ${scr.name} (${scr.route}) [PROPOSTA] ---`);
        lines.push(`Objetivo: ${scr.objective}`);
        lines.push(`Elementos visuais e componentes:`);
        scr.mainElements.forEach((el) => lines.push(`  - ${el}`));
        lines.push(`Botões, funcionalidades e interações:`);
        scr.buttonsAndActions.forEach((btn) => lines.push(`  - ${btn}`));
        lines.push(`Animações e efeitos 3D: ${scr.effects3DAndMotion}`);
        lines.push('');
      });
      appendSectionData(10, 'Arquitetura das Telas');
      break;
    }

    case 11: {
      lines.push(`WhatsApp: ${proposal.strategies.whatsappStrategy}`);
      lines.push('');
      lines.push(`Redes Sociais: ${proposal.strategies.socialMediaStrategy}`);
      lines.push('');
      lines.push(`Estratégias para aumentar conversões:`);
      proposal.strategies.commercialOpportunities.forEach((op) => lines.push(`  - ${op}`));
      lines.push('');
      appendSectionData(11, 'Funcionalidades e Conversão');
      break;
    }

    case 12: {
      lines.push(`Integrações recomendadas [PROPOSTA]:`);
      proposal.strategies.recommendedIntegrations.forEach((item) => lines.push(`  - ${item}`));
      lines.push('');
      appendSectionData(13, 'Integrações Recomendadas');
      break;
    }

    case 13: {
      lines.push(`Direção 3D e Interatividade: ${proposal.visualIdentity.style3DAndEffects}`);
      lines.push('');
      appendSectionData(12, 'Experiência do Usuário');
      appendSectionData(14, 'Direção de Arte');
      break;
    }

    case 14: {
      lines.push(`Provedor de Arquitetura: ${proposal.providerInfo.providerName} (${proposal.providerInfo.model})`);
      lines.push('');
      appendSectionData(15, 'Arquitetura e Recomendações Técnicas');
      break;
    }

    case 15: {
      const pendingItems = missingChecklist.filter(
        (m) => m.status !== 'Não aplicável'
      );
      lines.push(`Dados que precisam ser preenchidos (${pendingItems.length}):`);
      if (pendingItems.length > 0) {
        pendingItems.forEach((item) =>
          lines.push(`  - ${item.field} [${item.status}]: ${item.detail}`)
        );
      } else {
        lines.push(`  - Todos os campos principais foram confirmados.`);
      }
      lines.push('');
      lines.push(`Integrações e recursos a configurar antes da publicação:`);
      proposal.strategies.recommendedIntegrations.forEach((int) => lines.push(`  - ${int}`));
      lines.push('');
      appendSectionData(15, 'Plano de Implementação');
      break;
    }
  }

  return lines.join('\n').trim();
}

/**
 * Generates the complete 15-chapter architectural dossier document for "COPIAR RELATÓRIO COMPLETO".
 */
export function formatFullReportText(
  proposal: ArchitecturalProposal,
  dossier?: ConsolidatedDossier | null
): string {
  const companyTitle =
    dossier?.company.nomeComercial[0]?.value ||
    dossier?.moduleA.businessName ||
    proposal.appConcept.appNameSuggestion;

  const header = [
    '######################################################################',
    'VIRA SCANNER 3D — RELATÓRIO ARQUITETÔNICO COMPLETO (15 CAPÍTULOS)',
    `Empresa: ${companyTitle}`,
    `Aplicativo Proposto: ${proposal.appConcept.appNameSuggestion}`,
    `Segmento: ${proposal.appConcept.commercialSegment}`,
    `Gerado em: ${new Date(proposal.providerInfo.generatedAt).toLocaleString('pt-BR')}`,
    '######################################################################',
  ].join('\n');

  const chapters = REPORT_CHAPTERS.map((ch) =>
    formatChapterText(ch.number, proposal, dossier)
  );

  return [header, ...chapters].join('\n\n\n');
}
