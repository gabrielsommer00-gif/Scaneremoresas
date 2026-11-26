import {
  ConsolidatedCompanyProfile,
  ConsolidatedDossier,
  DivergenceRecord,
  EngineId,
  ModuleAOutput,
  ModuleBOutput,
  ModuleCOutput,
  ProvenanceItem,
  SourceRecord,
} from '../../src/types/scanner.ts';
import {
  buildBusinessIdentity,
  isMatchingSocialProfileUrl,
} from '../utils/relevanceFilter.ts';

function addUniqueProvenance(
  list: ProvenanceItem[],
  value: string,
  source: string,
  engine: EngineId,
  normalizer?: (v: string) => string
) {
  const clean = value.trim();
  if (!clean) return;
  const key = normalizer ? normalizer(clean) : clean.toLowerCase();
  if (!key) return;

  const existing = list.find(
    (item) => (normalizer ? normalizer(item.value) : item.value.toLowerCase()) === key
  );
  if (existing) {
    if (!existing.sources.includes(source)) {
      existing.sources.push(source);
    }
  } else {
    list.push({
      value: clean,
      sources: [source],
      engine,
    });
  }
}

function digitsOnly(v: string): string {
  return v.replace(/\D/g, '');
}

function classifyUrl(urlStr: string): 'instagram' | 'facebook' | 'directory' | 'website' {
  try {
    const h = new URL(urlStr).hostname.toLowerCase();
    if (h.includes('instagram.com')) return 'instagram';
    if (h.includes('facebook.com') || h.includes('fb.com')) return 'facebook';
    if (
      h.includes('cnpj') ||
      h.includes('econodata') ||
      h.includes('casadosdados') ||
      h.includes('solutudo') ||
      h.includes('telelistas') ||
      h.includes('reclameaqui') ||
      h.includes('tripadvisor') ||
      h.includes('guiamais') ||
      h.includes('apontador') ||
      h.includes('ifood') ||
      h.includes('jusbrasil') ||
      h.includes('linkedin.com') ||
      h.includes('youtube.com') ||
      h.includes('tiktok.com')
    ) {
      return 'directory';
    }
    return 'website';
  } catch {
    return 'directory';
  }
}

export function runModuleDOrganize(params: {
  moduleA: ModuleAOutput;
  moduleB: ModuleBOutput;
  moduleC: ModuleCOutput;
  additionalUrls?: string[];
  manualNotes?: string;
}): ConsolidatedDossier {
  const { moduleA, moduleB, moduleC, additionalUrls = [], manualNotes = '' } = params;
  const identity = buildBusinessIdentity(moduleA);

  const company: ConsolidatedCompanyProfile = {
    nomeComercial: [],
    endereco: [],
    telefones: [],
    whatsapp: [],
    horariosFuncionamento: [],
    localizacao: {
      texto: moduleA.cityOrLocationHint || moduleA.addressHint || '',
      coordinates: moduleA.coordinates,
      mapsUrl: moduleA.canonicalUrl,
    },
    cnpj: [],
    cnpjOficial: moduleC.cnpjData,
    produtosEServicos: [],
    avaliacoesEComentarios: [],
    diferenciaisComerciais: [],
    instagram: [],
    facebook: [],
    siteOficial: [],
    outrasPaginas: [],
    fotografiasPublicas: [],
    identidadeVisualClues: {
      coresDetectadas: [],
      observacoes: [],
    },
    posicionamentoComercial: [],
  };

  // 1. Seed from Module A (always confirmed as user-supplied / Google Maps origin)
  addUniqueProvenance(
    company.nomeComercial,
    moduleA.businessName,
    moduleA.canonicalUrl,
    'google_maps'
  );
  if (moduleA.addressHint) {
    addUniqueProvenance(company.endereco, moduleA.addressHint, moduleA.canonicalUrl, 'google_maps');
  }
  if (moduleA.categoryHint) {
    addUniqueProvenance(
      company.posicionamentoComercial,
      `Categoria no Google Maps: ${moduleA.categoryHint}`,
      moduleA.canonicalUrl,
      'google_maps'
    );
  }
  if (moduleA.ratingHint || moduleA.reviewCountHint) {
    const ratingText = [moduleA.ratingHint, moduleA.reviewCountHint].filter(Boolean).join(' · ');
    addUniqueProvenance(
      company.avaliacoesEComentarios,
      ratingText,
      moduleA.canonicalUrl,
      'google_maps'
    );
  }
  if (moduleA.ogImage) {
    addUniqueProvenance(
      company.fotografiasPublicas,
      moduleA.ogImage,
      moduleA.canonicalUrl,
      'google_maps'
    );
  }

  // 2. Register sources with strict relevance classification
  const sourcesMap = new Map<string, SourceRecord>();

  const mapsExtractedSummary: string[] = [`Nome: ${moduleA.businessName}`];
  if (moduleA.addressHint) mapsExtractedSummary.push(`Endereço: ${moduleA.addressHint}`);
  if (moduleA.categoryHint) mapsExtractedSummary.push(`Categoria: ${moduleA.categoryHint}`);
  if (moduleA.ratingHint) mapsExtractedSummary.push(`Avaliação: ${moduleA.ratingHint}`);

  sourcesMap.set(moduleA.canonicalUrl, {
    id: 'src-maps',
    engine: 'google_maps',
    title: `${moduleA.businessName} (${moduleA.detectedFormat || 'Google Maps'})`,
    url: moduleA.canonicalUrl,
    snippet: moduleA.mapsNote,
    status:
      moduleA.mapsStatus === 'blocked' || moduleA.mapsStatus === 'error'
        ? 'blocked'
        : 'accessible',
    reason: moduleA.mapsStatus === 'success' ? undefined : moduleA.mapsNote,
    relevance: 'CONFIRMADO',
    relevanceScore: 100,
    relevanceReason: 'Origem direta informada pelo usuário / Google Maps.',
    isOfficialSource: true,
    extractedSummary: mapsExtractedSummary,
    fetchedAt: new Date().toISOString(),
  });

  // Process Module B relevant results (ONLY CONFIRMADO fills official profile fields!)
  moduleB.results.forEach((item, idx) => {
    const extractedFromSnippet: string[] = [];

    if (item.relevance === 'CONFIRMADO') {
      const kind = classifyUrl(item.url);
      if (kind === 'instagram') {
        if (isMatchingSocialProfileUrl(item.url, identity)) {
          addUniqueProvenance(company.instagram, item.url, item.url, item.engine);
          extractedFromSnippet.push('Perfil Instagram compatível');
        }
      } else if (kind === 'facebook') {
        if (isMatchingSocialProfileUrl(item.url, identity)) {
          addUniqueProvenance(company.facebook, item.url, item.url, item.engine);
          extractedFromSnippet.push('Página Facebook compatível');
        }
      } else if (kind === 'website' && item.isOfficialSource) {
        addUniqueProvenance(company.siteOficial, item.url, item.url, item.engine);
        extractedFromSnippet.push('Site oficial candidato');
      } else {
        addUniqueProvenance(
          company.outrasPaginas,
          `${item.title} (${item.url})`,
          item.url,
          item.engine
        );
        extractedFromSnippet.push('Página relacionada confirmada');
      }

      const snippetFull = `${item.title} ${item.snippet}`;
      const phonesInSnippet =
        snippetFull.match(/(?:\+55\s?)?(?:\(?\d{2}\)?\s?)(?:9\s?\d{4}|\d{4})[-.\s]?\d{4}\b/g) ||
        [];
      for (const ph of phonesInSnippet) {
        addUniqueProvenance(company.telefones, ph, item.url, item.engine, digitsOnly);
        extractedFromSnippet.push(`Telefone: ${ph}`);
      }
      const cnpjsInSnippet = snippetFull.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g) || [];
      for (const cnpj of cnpjsInSnippet) {
        addUniqueProvenance(company.cnpj, cnpj, item.url, item.engine, digitsOnly);
        extractedFromSnippet.push(`CNPJ: ${cnpj}`);
      }

      if (/(avaliaç|estrelas|nota\s+\d|comentário|reclame)/i.test(snippetFull) && item.snippet) {
        addUniqueProvenance(company.avaliacoesEComentarios, item.snippet, item.url, item.engine);
        extractedFromSnippet.push('Menção a avaliações');
      }
    }

    if (!sourcesMap.has(item.url)) {
      sourcesMap.set(item.url, {
        id: `src-b-${idx}`,
        engine: item.engine,
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        status: 'accessible',
        relevance: item.relevance,
        relevanceScore: item.relevanceScore,
        relevanceReason: item.relevanceReason,
        isOfficialSource: item.isOfficialSource,
        extractedSummary: extractedFromSnippet,
        fetchedAt: new Date().toISOString(),
      });
    }
  });

  // Register discarded/unrelated search hits separately for auditability in Sources Panel (never used in company fields!)
  moduleB.discardedResults.forEach((item, idx) => {
    if (!sourcesMap.has(item.url)) {
      sourcesMap.set(item.url, {
        id: `src-disc-${idx}`,
        engine: item.engine,
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        status: 'accessible',
        relevance: item.relevance,
        relevanceScore: item.relevanceScore,
        relevanceReason: item.relevanceReason,
        isOfficialSource: false,
        extractedSummary: ['Descartado — não utilizado no dossiê'],
        fetchedAt: new Date().toISOString(),
      });
    }
  });

  // 3. Enrich ONLY from CONFIRMADO extracted pages in Module C
  const colorSet = new Set<string>();
  const visualNotes: string[] = [];

  for (const page of moduleC.extractedPages) {
    const pageExtractedSummary: string[] = [];
    if (page.relevance === 'CONFIRMADO' && page.status === 'accessible') {
      if (page.phones.length > 0) pageExtractedSummary.push(`Telefones: ${page.phones.join(', ')}`);
      if (page.whatsappLinks.length > 0) pageExtractedSummary.push(`WhatsApp: ${page.whatsappLinks.length} link(s)`);
      if (page.socialLinks.instagram.length > 0) pageExtractedSummary.push(`Instagram: ${page.socialLinks.instagram[0]}`);
      if (page.socialLinks.facebook.length > 0) pageExtractedSummary.push(`Facebook: ${page.socialLinks.facebook[0]}`);
      if (page.productServiceHints.length > 0) pageExtractedSummary.push(`${page.productServiceHints.length} produto(s)/serviço(s)`);
      if (page.hoursSnippets.length > 0) pageExtractedSummary.push('Horários encontrados');
      if (page.themeColors.length > 0) pageExtractedSummary.push(`Cores CSS: ${page.themeColors.join(', ')}`);
    } else if (page.relevance === 'NAO_RELACIONADO' || page.relevance === 'DESCARTADO') {
      pageExtractedSummary.push('Descartado após verificação do conteúdo da página');
    }

    const existingSource = sourcesMap.get(page.url);
    if (existingSource) {
      existingSource.status = page.status;
      existingSource.reason = page.errorReason;
      existingSource.relevance = page.relevance;
      existingSource.relevanceScore = page.relevanceScore;
      existingSource.relevanceReason = page.relevanceReason;
      existingSource.isOfficialSource = page.isOfficialSource;
      if (pageExtractedSummary.length > 0) {
        existingSource.extractedSummary = Array.from(
          new Set([...existingSource.extractedSummary, ...pageExtractedSummary])
        );
      }
    } else {
      sourcesMap.set(page.url, {
        id: `src-c-${sourcesMap.size}`,
        engine: page.engine,
        title: page.title || page.url,
        url: page.url,
        snippet: page.description || page.textExcerpt.slice(0, 180),
        status: page.status,
        reason: page.errorReason,
        relevance: page.relevance,
        relevanceScore: page.relevanceScore,
        relevanceReason: page.relevanceReason,
        isOfficialSource: page.isOfficialSource,
        extractedSummary: pageExtractedSummary,
        fetchedAt: page.fetchedAt,
      });
    }

    // STRICT PROTECTION: ONLY CONFIRMADO accessible pages populate official company fields!
    if (page.status !== 'accessible' || page.relevance !== 'CONFIRMADO') continue;

    if (page.isOfficialSource) {
      addUniqueProvenance(company.siteOficial, page.url, page.url, page.engine);
    }

    if (page.description) {
      addUniqueProvenance(
        company.posicionamentoComercial,
        page.description,
        page.url,
        page.engine
      );
    }
    for (const ph of page.phones) {
      addUniqueProvenance(company.telefones, ph, page.url, page.engine, digitsOnly);
    }
    for (const wa of page.whatsappLinks) {
      addUniqueProvenance(company.whatsapp, wa, page.url, page.engine);
    }
    for (const cnpj of page.cnpjs) {
      addUniqueProvenance(company.cnpj, cnpj, page.url, page.engine, digitsOnly);
    }
    for (const ig of page.socialLinks.instagram) {
      addUniqueProvenance(company.instagram, ig, page.url, page.engine);
    }
    for (const fb of page.socialLinks.facebook) {
      addUniqueProvenance(company.facebook, fb, page.url, page.engine);
    }
    for (const hr of page.hoursSnippets) {
      addUniqueProvenance(company.horariosFuncionamento, hr, page.url, page.engine);
    }
    for (const prod of page.productServiceHints) {
      addUniqueProvenance(company.produtosEServicos, prod, page.url, page.engine);
    }
    for (const rev of page.reviewSnippets) {
      addUniqueProvenance(company.avaliacoesEComentarios, rev, page.url, page.engine);
    }
    for (const img of page.imageUrls) {
      addUniqueProvenance(company.fotografiasPublicas, img, page.url, page.engine);
    }
    if (page.isOfficialSource) {
      for (const hex of page.themeColors) {
        colorSet.add(hex);
      }
      if (page.themeColors.length > 0) {
        visualNotes.push(
          `Cores detectadas no CSS/metadados oficiais de ${page.url}: ${page.themeColors.join(', ')}`
        );
      }
    }
  }

  // 4. Enrich from Official CNPJ Registry (BrasilAPI) if validated against business identity
  if (moduleC.cnpjData) {
    const c = moduleC.cnpjData;
    addUniqueProvenance(company.cnpj, c.cnpj, c.sourceUrl, 'cnpj_registry', digitsOnly);
    if (c.nomeFantasia) {
      addUniqueProvenance(company.nomeComercial, c.nomeFantasia, c.sourceUrl, 'cnpj_registry');
    } else if (c.razaoSocial) {
      addUniqueProvenance(company.nomeComercial, c.razaoSocial, c.sourceUrl, 'cnpj_registry');
    }
    if (c.enderecoCompleto) {
      addUniqueProvenance(company.endereco, c.enderecoCompleto, c.sourceUrl, 'cnpj_registry');
    }
    if (c.telefone) {
      addUniqueProvenance(company.telefones, c.telefone, c.sourceUrl, 'cnpj_registry', digitsOnly);
    }
    if (c.atividadePrincipal) {
      addUniqueProvenance(
        company.produtosEServicos,
        `CNAE Principal: ${c.atividadePrincipal}`,
        c.sourceUrl,
        'cnpj_registry'
      );
    }
    sourcesMap.set(c.sourceUrl, {
      id: 'src-cnpj-api',
      engine: 'cnpj_registry',
      title: `Cadastro Público CNPJ ${c.cnpj} (${c.razaoSocial})`,
      url: c.sourceUrl,
      snippet: `Situação: ${c.situacaoCadastral} · Atividade: ${c.atividadePrincipal}`,
      status: 'accessible',
      relevance: 'CONFIRMADO',
      relevanceScore: 100,
      relevanceReason: 'Cadastro oficial de CNPJ validado pelo nome empresarial.',
      isOfficialSource: true,
      extractedSummary: [
        `Razão Social: ${c.razaoSocial}`,
        `Situação: ${c.situacaoCadastral}`,
        c.enderecoCompleto ? `Endereço: ${c.enderecoCompleto}` : '',
      ].filter(Boolean),
      fetchedAt: new Date().toISOString(),
    });
  }

  // 5. Incorporate User Manual Notes
  if (manualNotes.trim()) {
    addUniqueProvenance(
      company.diferenciaisComerciais,
      `Informação fornecida pelo usuário: ${manualNotes.trim()}`,
      'Informação manual do usuário',
      'user_supplement'
    );
  }

  company.identidadeVisualClues = {
    coresDetectadas: Array.from(colorSet).slice(0, 8),
    observacoes: visualNotes.slice(0, 4),
  };

  // 6. Detect Divergences across confirmed sources
  const divergences: DivergenceRecord[] = [];
  if (company.telefones.length > 1) {
    const distinctPhones = company.telefones.slice(0, 4);
    if (distinctPhones.length > 1) {
      divergences.push({
        field: 'Telefones',
        values: distinctPhones.map((p) => ({ value: p.value, source: p.sources[0] || p.engine })),
        note: 'Foram encontrados múltiplos números de telefone em fontes confirmadas distintas; recomenda-se confirmar qual é o canal principal.',
      });
    }
  }
  if (company.endereco.length > 1) {
    divergences.push({
      field: 'Endereço',
      values: company.endereco
        .slice(0, 3)
        .map((e) => ({ value: e.value, source: e.sources[0] || e.engine })),
      note: 'Endereços formatados de maneira diferente ou potencialmente divergentes entre Google Maps, site ou cadastro CNPJ.',
    });
  }

  // 7. Inventory Confirmed vs Missing fields
  const fieldChecks: Array<{ label: string; found: boolean }> = [
    { label: 'Nome comercial', found: company.nomeComercial.length > 0 },
    { label: 'Endereço', found: company.endereco.length > 0 },
    { label: 'Telefone', found: company.telefones.length > 0 },
    { label: 'WhatsApp', found: company.whatsapp.length > 0 },
    { label: 'Horários de funcionamento', found: company.horariosFuncionamento.length > 0 },
    {
      label: 'Localização / Coordenadas',
      found: Boolean(company.localizacao.texto || company.localizacao.coordinates),
    },
    { label: 'CNPJ', found: company.cnpj.length > 0 },
    { label: 'Produtos e serviços', found: company.produtosEServicos.length > 0 },
    { label: 'Avaliações e comentários', found: company.avaliacoesEComentarios.length > 0 },
    { label: 'Diferenciais comerciais', found: company.diferenciaisComerciais.length > 0 },
    { label: 'Instagram', found: company.instagram.length > 0 },
    { label: 'Facebook', found: company.facebook.length > 0 },
    { label: 'Site oficial', found: company.siteOficial.length > 0 },
    { label: 'Outras páginas relacionadas', found: company.outrasPaginas.length > 0 },
    { label: 'Fotografias públicas', found: company.fotografiasPublicas.length > 0 },
    {
      label: 'Identidade visual / Posicionamento',
      found:
        company.identidadeVisualClues.coresDetectadas.length > 0 ||
        company.posicionamentoComercial.length > 0,
    },
  ];

  const confirmedFields = fieldChecks.filter((f) => f.found).map((f) => f.label);
  const missingFields = fieldChecks.filter((f) => !f.found).map((f) => f.label);

  const blockedSources: ConsolidatedDossier['blockedSources'] = [];
  for (const eng of moduleB.engineStatuses) {
    if (eng.status === 'blocked' || eng.status === 'error') {
      blockedSources.push({
        url: eng.label,
        engine: eng.engine,
        reason: eng.detail,
      });
    }
  }
  for (const blk of moduleC.blockedUrls) {
    blockedSources.push({
      url: blk.url,
      engine: 'web_extractor',
      reason: blk.reason,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    moduleA,
    moduleB,
    moduleC,
    company,
    confirmedFields,
    missingFields,
    divergences,
    sources: Array.from(sourcesMap.values()),
    blockedSources,
    userSupplements: {
      additionalUrls,
      manualNotes,
    },
  };
}
