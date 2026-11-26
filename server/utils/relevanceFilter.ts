import {
  ModuleAOutput,
  RelevanceClassification,
} from '../../src/types/scanner.ts';

const PORTUGUESE_STOPWORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'com',
  'para',
  'por',
  'a',
  'o',
  'as',
  'os',
  'um',
  'uma',
  'ltda',
  'me',
  'epp',
  'eireli',
  'sa',
  's/a',
  'cia',
]);

const GENERIC_BUSINESS_WORDS = new Set([
  'casa',
  'loja',
  'centro',
  'espaco',
  'studio',
  'atendimento',
  'comercio',
  'servicos',
  'servico',
  'produtos',
  'produto',
  'empresa',
  'grupo',
  'oficial',
  'brasil',
]);

const SPAM_OR_IRRELEVANT_DOMAINS = [
  'calculadora',
  'somatematica',
  'todamateria',
  'brasilescola',
  'mundoeducacao',
  'infoescola',
  'brainly',
  'symbolab',
  'wolframalpha',
  'desmos',
  'mathway',
  'rapidtables',
  'convertunits',
  'metric-conversions',
  'calculatorsoup',
  'omnicalculator',
  'dicio.com',
  'significados.com',
  'priberam',
  'michaelis',
  'linguee',
  'reverso.net',
  'translate.google',
  'wikipedia.org',
  'wikimedia.org',
  'stackoverflow.com',
  'github.com',
  'npmjs.com',
  'w3schools.com',
  'developer.mozilla.org',
  'pinterest.',
  'freepik.',
  'shutterstock.',
  'istockphoto.',
  'vecteezy.',
  'mercadolivre.',
  'amazon.',
  'shopee.',
  'aliexpress.',
  'magazineluiza.',
];

const UNRELATED_TOPIC_KEYWORDS = [
  'calculadora',
  'calculator',
  'conversor de',
  'fórmula matemática',
  'equação',
  'raiz quadrada',
  'regra de três',
  'porcentagem online',
  'dicionário',
  'significado de',
  'sinônimo de',
  'tradução de',
  'sommerfeld',
];

export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactAlnum(text: string): string {
  return normalizeForMatch(text).replace(/\s+/g, '');
}

export interface BusinessIdentity {
  rawName: string;
  normalizedFullName: string;
  compactFullName: string;
  significantTokens: string[];
  coreBrandTokens: string[];
  locationTokens: string[];
  segmentKeywords: string[];
}

export function buildBusinessIdentity(moduleA: ModuleAOutput): BusinessIdentity {
  const rawName = moduleA.businessName.trim();
  const normalizedFullName = normalizeForMatch(rawName);
  const compactFullName = normalizedFullName.replace(/\s+/g, '');

  const allTokens = normalizedFullName
    .split(' ')
    .filter((t) => t.length >= 2 && !PORTUGUESE_STOPWORDS.has(t));

  const significantTokens = allTokens.filter((t) => t.length >= 3);
  const nonGeneric = significantTokens.filter((t) => !GENERIC_BUSINESS_WORDS.has(t));
  const coreBrandTokens = nonGeneric.length > 0 ? nonGeneric : significantTokens;

  const locationRaw = normalizeForMatch(
    `${moduleA.cityOrLocationHint} ${moduleA.addressHint}`
  );
  const locationTokens = Array.from(
    new Set(
      locationRaw
        .split(' ')
        .filter((t) => t.length >= 3 && !PORTUGUESE_STOPWORDS.has(t) && !/^\d+$/.test(t))
    )
  ).slice(0, 6);

  const segmentSource = normalizeForMatch(`${rawName} ${moduleA.categoryHint}`);
  const segmentKeywords = Array.from(
    new Set(
      segmentSource
        .split(' ')
        .filter((t) => t.length >= 4 && !PORTUGUESE_STOPWORDS.has(t))
    )
  ).slice(0, 5);

  return {
    rawName,
    normalizedFullName,
    compactFullName,
    significantTokens,
    coreBrandTokens,
    locationTokens,
    segmentKeywords,
  };
}

export function buildSmartBusinessQueries(identity: BusinessIdentity, moduleA: ModuleAOutput): string[] {
  const nameQuoted = `"${identity.rawName.replace(/["']/g, '').trim()}"`;
  const city = moduleA.cityOrLocationHint.trim();
  const productHint =
    identity.segmentKeywords.find((k) => k !== identity.coreBrandTokens[0]) ||
    moduleA.categoryHint.trim();

  const queries = [
    city ? `${nameQuoted} ${city}` : nameQuoted,
    nameQuoted,
    `${nameQuoted} endereço`,
    `${nameQuoted} telefone`,
    `${nameQuoted} Instagram`,
    `${nameQuoted} Facebook`,
    productHint ? `${nameQuoted} ${productHint}` : `${nameQuoted} produtos`,
    `${nameQuoted} avaliações`,
    `${nameQuoted} CNPJ OR site`,
  ];

  return Array.from(new Set(queries.map((q) => q.replace(/\s+/g, ' ').trim()).filter(Boolean)));
}

export function isMatchingSocialProfileUrl(urlStr: string, identity: BusinessIdentity): boolean {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    const pathParts = u.pathname
      .toLowerCase()
      .split('/')
      .filter(Boolean);
    if (pathParts.length === 0) return false;

    const handle = compactAlnum(pathParts[0]);
    if (!handle || ['p', 'reel', 'explore', 'stories', 'sharer', 'share', 'login'].includes(handle)) {
      return false;
    }

    if (host.includes('instagram.com') || host.includes('facebook.com') || host.includes('fb.com')) {
      if (identity.compactFullName.length >= 5 && handle.includes(identity.compactFullName.slice(0, 8))) {
        return true;
      }
      const matchedTokens = identity.coreBrandTokens.filter((t) => handle.includes(t));
      return matchedTokens.length >= Math.min(2, identity.coreBrandTokens.length) ||
        (matchedTokens.length >= 1 && identity.coreBrandTokens[0] === matchedTokens[0] && matchedTokens[0].length >= 5);
    }
    return false;
  } catch {
    return false;
  }
}

export interface RelevanceEvaluation {
  classification: RelevanceClassification;
  score: number;
  reason: string;
  isOfficialSource: boolean;
}

export function evaluateRelevance(
  identity: BusinessIdentity,
  candidate: {
    url: string;
    title: string;
    snippet: string;
    bodyText?: string;
  }
): RelevanceEvaluation {
  const urlLower = candidate.url.toLowerCase();
  let host = '';
  let urlCompact = '';
  try {
    const parsed = new URL(candidate.url);
    host = parsed.hostname.toLowerCase();
    urlCompact = compactAlnum(`${host} ${parsed.pathname}`);
  } catch {
    return {
      classification: 'DESCARTADO',
      score: 0,
      reason: 'URL malformada.',
      isOfficialSource: false,
    };
  }

  const titleNorm = normalizeForMatch(candidate.title);
  const snippetNorm = normalizeForMatch(candidate.snippet);
  const bodyNorm = normalizeForMatch(candidate.bodyText || '');
  const combinedNorm = `${titleNorm} ${snippetNorm} ${bodyNorm}`.trim();

  // 1. Check spam / unrelated calculator / math / dictionary / marketplace blocklist
  const isBlockedDomain = SPAM_OR_IRRELEVANT_DOMAINS.some((d) => host.includes(d));
  const hasUnrelatedTopic = UNRELATED_TOPIC_KEYWORDS.some(
    (kw) =>
      (titleNorm.includes(normalizeForMatch(kw)) || host.includes(normalizeForMatch(kw))) &&
      !identity.normalizedFullName.includes(normalizeForMatch(kw))
  );

  if (isBlockedDomain || hasUnrelatedTopic) {
    return {
      classification: 'DESCARTADO',
      score: 0,
      reason: 'Conteúdo genérico, calculadora, educativo ou de terceiros sem relação com a empresa.',
      isOfficialSource: false,
    };
  }

  // 2. Check full business name match
  const exactFullInTitle =
    identity.normalizedFullName.length >= 5 && titleNorm.includes(identity.normalizedFullName);
  const exactFullInSnippetOrBody =
    identity.normalizedFullName.length >= 5 &&
    (snippetNorm.includes(identity.normalizedFullName) ||
      bodyNorm.includes(identity.normalizedFullName));
  const compactBrandInUrl =
    identity.compactFullName.length >= 5 &&
    (urlCompact.includes(identity.compactFullName) ||
      (identity.coreBrandTokens.length >= 2 &&
        urlCompact.includes(`${identity.coreBrandTokens[0]}${identity.coreBrandTokens[1]}`)));

  // 3. Token overlap analysis
  const tokenHitsInTitle = identity.significantTokens.filter((t) => titleNorm.includes(t));
  const tokenHitsCombined = identity.significantTokens.filter((t) => combinedNorm.includes(t));
  const coreHitsCombined = identity.coreBrandTokens.filter((t) => combinedNorm.includes(t));
  const locationHits = identity.locationTokens.filter((t) => combinedNorm.includes(t));

  // If ZERO core brand tokens appear anywhere in title/snippet/body/URL, it cannot belong to this business!
  const anyCoreInUrl = identity.coreBrandTokens.some((t) => t.length >= 4 && urlCompact.includes(t));
  if (coreHitsCombined.length === 0 && !anyCoreInUrl) {
    return {
      classification: 'NAO_RELACIONADO',
      score: 5,
      reason: 'Não menciona os termos principais do nome comercial da empresa.',
      isOfficialSource: false,
    };
  }

  let score = 0;
  const reasons: string[] = [];

  if (exactFullInTitle) {
    score += 75;
    reasons.push('Nome comercial exato no título');
  } else if (exactFullInSnippetOrBody) {
    score += 65;
    reasons.push('Nome comercial exato no conteúdo');
  }

  if (compactBrandInUrl) {
    score += 40;
    reasons.push('Domínio/perfil corresponde ao nome da empresa');
  }

  if (!exactFullInTitle && !exactFullInSnippetOrBody) {
    const ratioTitle =
      identity.significantTokens.length > 0
        ? tokenHitsInTitle.length / identity.significantTokens.length
        : 0;
    const ratioCombined =
      identity.significantTokens.length > 0
        ? tokenHitsCombined.length / identity.significantTokens.length
        : 0;

    if (ratioTitle >= 0.75 && tokenHitsInTitle.length >= 2) {
      score += 50;
      reasons.push(`Alta correspondência de termos no título (${tokenHitsInTitle.join(', ')})`);
    } else if (ratioCombined >= 0.75 && tokenHitsCombined.length >= 2) {
      score += 42;
      reasons.push(`Correspondência de termos no conteúdo (${tokenHitsCombined.join(', ')})`);
    } else if (coreHitsCombined.length >= 1) {
      score += 20;
      reasons.push(`Menção parcial (${coreHitsCombined.join(', ')})`);
    }
  }

  if (locationHits.length > 0) {
    score += 20;
    reasons.push(`Localização compatível (${locationHits.join(', ')})`);
  }

  const isSocialMatch = isMatchingSocialProfileUrl(candidate.url, identity);
  if (isSocialMatch) {
    score += 35;
    reasons.push('Perfil social compatível com a marca');
  }

  const isDirectoryDomain =
    host.includes('cnpj') ||
    host.includes('econodata') ||
    host.includes('casadosdados') ||
    host.includes('solutudo') ||
    host.includes('telelistas') ||
    host.includes('reclameaqui') ||
    host.includes('tripadvisor') ||
    host.includes('ifood') ||
    host.includes('guiamais') ||
    host.includes('apontador');

  const isOfficialSource =
    !isDirectoryDomain &&
    (compactBrandInUrl || isSocialMatch || (exactFullInTitle && score >= 75));

  // If page body was actually fetched (Module C re-verification), require confirmed business name/tokens inside body or title
  if (candidate.bodyText !== undefined && candidate.bodyText.length > 100) {
    const bodyHasEnough =
      exactFullInTitle ||
      exactFullInSnippetOrBody ||
      (tokenHitsCombined.length >= Math.min(2, identity.significantTokens.length) &&
        coreHitsCombined.length >= 1);
    if (!bodyHasEnough) {
      return {
        classification: 'NAO_RELACIONADO',
        score: Math.min(score, 25),
        reason: 'Página acessada não confirma relação real com a empresa no conteúdo.',
        isOfficialSource: false,
      };
    }
  }

  // Final tier classification
  let classification: RelevanceClassification;
  if (score >= 70) {
    classification = 'CONFIRMADO';
  } else if (score >= 40) {
    classification = 'PROVAVEL';
  } else if (score > 0) {
    classification = 'NAO_RELACIONADO';
  } else {
    classification = 'DESCARTADO';
  }

  // Extra guard: social network URL that does NOT match the brand handle and lacks exact full name
  if (
    (host.includes('instagram.com') || host.includes('facebook.com')) &&
    !isSocialMatch &&
    !exactFullInTitle &&
    !exactFullInSnippetOrBody
  ) {
    classification = 'NAO_RELACIONADO';
    score = Math.min(score, 25);
    reasons.push('Perfil social de terceiros sem correspondência com a marca');
  }

  // Prevent generic partial matches on common single words (e.g. just "sommer" without "bolos"/"doces" or location)
  if (
    identity.significantTokens.length >= 2 &&
    tokenHitsCombined.length < 2 &&
    !compactBrandInUrl &&
    !isSocialMatch
  ) {
    classification = 'NAO_RELACIONADO';
    score = Math.min(score, 25);
  }

  return {
    classification,
    score: Math.min(100, score),
    reason: reasons.join(' · ') || 'Baixa correspondência com o nome da empresa.',
    isOfficialSource: classification === 'CONFIRMADO' && isOfficialSource,
  };
}
