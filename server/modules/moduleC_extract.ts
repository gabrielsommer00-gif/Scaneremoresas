import * as cheerio from 'cheerio';
import {
  CnpjRegistryData,
  EngineId,
  ExtractedPageData,
  ModuleAOutput,
  ModuleBOutput,
  ModuleCOutput,
  RelevanceClassification,
} from '../../src/types/scanner.ts';
import {
  buildBusinessIdentity,
  BusinessIdentity,
  evaluateRelevance,
  isMatchingSocialProfileUrl,
  normalizeForMatch,
} from '../utils/relevanceFilter.ts';
import { safeFetch } from '../utils/urlSafety.ts';

const PHONE_REGEX =
  /(?:\+55\s?)?(?:\(?\d{2}\)?\s?)(?:9\s?\d{4}|\d{4})[-.\s]?\d{4}\b/g;
const CNPJ_REGEX = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const HEX_COLOR_REGEX = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;

function normalizeText(str: string): string {
  return str.replace(/\s+/g, ' ').trim();
}

function uniqueStrings(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function isValidCnpjDigits(digits: string): boolean {
  if (!/^\d{14}$/.test(digits)) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;
  const calc = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += parseInt(base[i], 10) * weights[i];
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calc(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === parseInt(digits[12], 10) && d2 === parseInt(digits[13], 10);
}

export async function lookupCnpjPublicRegistry(
  cnpjFormattedOrDigits: string,
  identity?: BusinessIdentity
): Promise<CnpjRegistryData | null> {
  const digits = cnpjFormattedOrDigits.replace(/\D/g, '');
  if (!isValidCnpjDigits(digits)) return null;

  const url = `https://brasilapi.com.br/api/cnpj/v1/${digits}`;
  const res = await safeFetch(url, {
    timeoutMs: 7000,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok || !res.body) return null;

  try {
    const data = JSON.parse(res.body) as Record<string, unknown>;
    const razaoSocial = String(data.razao_social || '');
    const nomeFantasia = String(data.nome_fantasia || '');

    // Verify the CNPJ actually belongs to this business when identity is provided
    if (identity) {
      const combinedCnpjNames = normalizeForMatch(`${razaoSocial} ${nomeFantasia}`);
      const hasBrandMatch = identity.coreBrandTokens.some(
        (t) => t.length >= 3 && combinedCnpjNames.includes(t)
      );
      if (!hasBrandMatch) {
        return null;
      }
    }

    const logradouro = [
      data.descricao_tipo_de_logradouro,
      data.logradouro,
      data.numero,
      data.complemento,
    ]
      .filter(Boolean)
      .join(' ');
    const cidadeUf = [data.bairro, data.municipio, data.uf, data.cep]
      .filter(Boolean)
      .join(' - ');
    return {
      cnpj: digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'),
      razaoSocial,
      nomeFantasia,
      situacaoCadastral: String(data.descricao_situacao_cadastral || ''),
      atividadePrincipal: String(data.cnae_fiscal_descricao || ''),
      enderecoCompleto: [logradouro, cidadeUf].filter(Boolean).join(', '),
      telefone: String(data.ddd_telefone_1 || ''),
      email: String(data.email || ''),
      abertura: String(data.data_inicio_atividade || ''),
      sourceUrl: url,
    };
  } catch {
    return null;
  }
}

export async function extractSinglePage(
  targetUrl: string,
  sourceEngine: EngineId,
  identity?: BusinessIdentity,
  priorRelevance?: {
    relevance: RelevanceClassification;
    score: number;
    reason: string;
    isOfficialSource?: boolean;
  }
): Promise<ExtractedPageData> {
  const fetchedAt = new Date().toISOString();
  const res = await safeFetch(targetUrl, { timeoutMs: 8000 });

  const fallbackRelevance = priorRelevance ?? {
    relevance: sourceEngine === 'user_supplement' ? ('CONFIRMADO' as const) : ('PROVAVEL' as const),
    score: sourceEngine === 'user_supplement' ? 95 : 50,
    reason:
      sourceEngine === 'user_supplement'
        ? 'Link público informado diretamente pelo usuário.'
        : 'Avaliado preliminarmente.',
    isOfficialSource: sourceEngine === 'user_supplement',
  };

  if (!res.ok) {
    const blocked =
      res.status === 401 ||
      res.status === 403 ||
      res.status === 429 ||
      res.status === 999 ||
      /blocked|forbidden|captcha|login/i.test(res.errorReason || '');
    return {
      url: targetUrl,
      engine: sourceEngine,
      status: blocked ? 'blocked' : 'error',
      httpStatus: res.status || undefined,
      errorReason: res.errorReason || `HTTP ${res.status}`,
      relevance: fallbackRelevance.relevance,
      relevanceScore: fallbackRelevance.score,
      relevanceReason: fallbackRelevance.reason,
      isOfficialSource: fallbackRelevance.isOfficialSource,
      title: '',
      description: '',
      ogImage: null,
      themeColors: [],
      phones: [],
      whatsappLinks: [],
      emails: [],
      cnpjs: [],
      socialLinks: {
        instagram: [],
        facebook: [],
        tiktok: [],
        linkedin: [],
        youtube: [],
      },
      hoursSnippets: [],
      productServiceHints: [],
      reviewSnippets: [],
      imageUrls: [],
      textExcerpt: '',
      fetchedAt,
    };
  }

  if (
    !res.contentType.includes('text/html') &&
    !res.contentType.includes('application/xhtml+xml') &&
    !res.contentType.includes('text/plain')
  ) {
    return {
      url: res.finalUrl,
      engine: sourceEngine,
      status: 'error',
      httpStatus: res.status,
      errorReason: `Tipo de conteúdo não textual (${res.contentType || 'desconhecido'}).`,
      relevance: fallbackRelevance.relevance,
      relevanceScore: fallbackRelevance.score,
      relevanceReason: fallbackRelevance.reason,
      isOfficialSource: fallbackRelevance.isOfficialSource,
      title: '',
      description: '',
      ogImage: null,
      themeColors: [],
      phones: [],
      whatsappLinks: [],
      emails: [],
      cnpjs: [],
      socialLinks: { instagram: [], facebook: [], tiktok: [], linkedin: [], youtube: [] },
      hoursSnippets: [],
      productServiceHints: [],
      reviewSnippets: [],
      imageUrls: [],
      textExcerpt: '',
      fetchedAt,
    };
  }

  const $ = cheerio.load(res.body);
  const pageTitle = normalizeText($('title').text());
  const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
  const metaDescription =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    '';
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim() || null;

  if (
    /login\s*[•·]\s*instagram/i.test(pageTitle) ||
    (/entrar no facebook|log into facebook/i.test(pageTitle) && res.body.length < 60000)
  ) {
    if (!metaDescription) {
      return {
        url: res.finalUrl,
        engine: sourceEngine,
        status: 'blocked',
        httpStatus: res.status,
        errorReason: 'Rede social exigiu login para visualizar conteúdo completo.',
        relevance: fallbackRelevance.relevance,
        relevanceScore: fallbackRelevance.score,
        relevanceReason: fallbackRelevance.reason,
        isOfficialSource: fallbackRelevance.isOfficialSource,
        title: ogTitle || pageTitle,
        description: '',
        ogImage,
        themeColors: [],
        phones: [],
        whatsappLinks: [],
        emails: [],
        cnpjs: [],
        socialLinks: { instagram: [], facebook: [], tiktok: [], linkedin: [], youtube: [] },
        hoursSnippets: [],
        productServiceHints: [],
        reviewSnippets: [],
        imageUrls: [],
        textExcerpt: '',
        fetchedAt,
      };
    }
  }

  // Extract visible body text first so we can verify real page relevance before accepting any contacts/data!
  const $clean = cheerio.load(res.body);
  $clean('script, style, noscript, svg, iframe').remove();
  const bodyText = normalizeText($clean('body').text());

  // Page-level relevance verification (never trust snippet alone!)
  let pageRel = fallbackRelevance;
  if (identity && sourceEngine !== 'user_supplement') {
    const evalPage = evaluateRelevance(identity, {
      url: res.finalUrl,
      title: ogTitle || pageTitle,
      snippet: metaDescription,
      bodyText: bodyText.slice(0, 5000),
    });
    pageRel = {
      relevance: evalPage.classification,
      score: evalPage.score,
      reason: evalPage.reason,
      isOfficialSource: evalPage.isOfficialSource,
    };
  }

  // If page is NAO_RELACIONADO or DESCARTADO, immediately return empty extracted entities so ZERO false data enters Module D!
  if (pageRel.relevance === 'NAO_RELACIONADO' || pageRel.relevance === 'DESCARTADO') {
    return {
      url: res.finalUrl,
      engine: sourceEngine,
      status: 'accessible',
      httpStatus: res.status,
      relevance: pageRel.relevance,
      relevanceScore: pageRel.score,
      relevanceReason: pageRel.reason,
      isOfficialSource: false,
      title: ogTitle || pageTitle,
      description: metaDescription,
      ogImage: null,
      themeColors: [],
      phones: [],
      whatsappLinks: [],
      emails: [],
      cnpjs: [],
      socialLinks: { instagram: [], facebook: [], tiktok: [], linkedin: [], youtube: [] },
      hoursSnippets: [],
      productServiceHints: [],
      reviewSnippets: [],
      imageUrls: [],
      textExcerpt: bodyText.slice(0, 400),
      fetchedAt,
    };
  }

  const themeColor = $('meta[name="theme-color"]').attr('content')?.trim() || '';
  const themeColors: string[] = [];

  // Only extract CSS colors from verified official company websites (never directories or social platforms)
  if (pageRel.isOfficialSource) {
    if (themeColor && /^#[0-9a-fA-F]{3,6}$/.test(themeColor)) {
      themeColors.push(themeColor.toUpperCase());
    }
    const styleText = $('style')
      .map((_, el) => $(el).html() || '')
      .get()
      .join(' ');
    const foundHexes = styleText.match(HEX_COLOR_REGEX) || [];
    for (const hex of foundHexes.slice(0, 10)) {
      const upper = hex.toUpperCase();
      if (!['#FFFFFF', '#FFF', '#000000', '#000'].includes(upper)) {
        themeColors.push(upper);
      }
    }
  }

  // Extract JSON-LD structured data
  const jsonLdProducts: string[] = [];
  const jsonLdHours: string[] = [];
  const jsonLdPhones: string[] = [];
  const jsonLdReviews: string[] = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed)
        ? parsed
        : parsed['@graph'] && Array.isArray(parsed['@graph'])
        ? parsed['@graph']
        : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        if (typeof node.telephone === 'string') jsonLdPhones.push(node.telephone);
        if (typeof node.openingHours === 'string') jsonLdHours.push(node.openingHours);
        if (Array.isArray(node.openingHours)) {
          jsonLdHours.push(...node.openingHours.map(String));
        }
        if (Array.isArray(node.openingHoursSpecification)) {
          for (const spec of node.openingHoursSpecification) {
            if (spec && typeof spec === 'object') {
              const days = Array.isArray(spec.dayOfWeek)
                ? spec.dayOfWeek.join(', ')
                : spec.dayOfWeek || '';
              if (days || spec.opens) {
                jsonLdHours.push(`${days}: ${spec.opens || ''} - ${spec.closes || ''}`.trim());
              }
            }
          }
        }
        if (node.aggregateRating && typeof node.aggregateRating === 'object') {
          const ar = node.aggregateRating as Record<string, unknown>;
          if (ar.ratingValue) {
            jsonLdReviews.push(
              `Nota ${ar.ratingValue}${ar.reviewCount ? ` (${ar.reviewCount} avaliações)` : ''}`
            );
          }
        }
        if (node['@type'] === 'Product' || node['@type'] === 'Service') {
          if (typeof node.name === 'string') jsonLdProducts.push(node.name);
        }
        if (node.makesOffer && Array.isArray(node.makesOffer)) {
          for (const offer of node.makesOffer) {
            if (offer?.itemOffered?.name) jsonLdProducts.push(String(offer.itemOffered.name));
          }
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  });

  // Links extraction with brand-ownership validation for social profiles
  const instagram: string[] = [];
  const facebook: string[] = [];
  const tiktok: string[] = [];
  const linkedin: string[] = [];
  const youtube: string[] = [];
  const whatsappLinks: string[] = [];
  const telLinks: string[] = [];
  const mailLinks: string[] = [];

  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    if (!href) return;
    const lower = href.toLowerCase();
    if (lower.startsWith('tel:')) {
      telLinks.push(href.replace(/^tel:/i, '').trim());
      return;
    }
    if (lower.startsWith('mailto:')) {
      mailLinks.push(href.replace(/^mailto:/i, '').split('?')[0].trim());
      return;
    }

    let absHref = href;
    try {
      absHref = new URL(href, res.finalUrl).toString();
    } catch {
      return;
    }
    if (!/^https?:\/\//i.test(absHref)) return;

    const absLower = absHref.toLowerCase();
    if (absLower.includes('instagram.com/') && !absLower.includes('/p/')) {
      if (!identity || pageRel.isOfficialSource || isMatchingSocialProfileUrl(absHref, identity)) {
        instagram.push(absHref);
      }
    } else if (absLower.includes('facebook.com/') && !absLower.includes('sharer')) {
      if (!identity || pageRel.isOfficialSource || isMatchingSocialProfileUrl(absHref, identity)) {
        facebook.push(absHref);
      }
    } else if (absLower.includes('tiktok.com/@')) {
      if (pageRel.isOfficialSource) tiktok.push(absHref);
    } else if (absLower.includes('linkedin.com/')) {
      if (pageRel.isOfficialSource) linkedin.push(absHref);
    } else if (absLower.includes('youtube.com/') || absLower.includes('youtu.be/')) {
      if (pageRel.isOfficialSource) youtube.push(absHref);
    } else if (absLower.includes('wa.me/') || absLower.includes('api.whatsapp.com/')) {
      if (pageRel.relevance === 'CONFIRMADO') {
        whatsappLinks.push(absHref);
      }
    }
  });

  // Public images only from confirmed sources
  const imageUrls: string[] = [];
  if (pageRel.relevance === 'CONFIRMADO') {
    if (ogImage && /^https?:\/\//i.test(ogImage)) imageUrls.push(ogImage);
    $clean('img[src]').each((_, el) => {
      const src = ($clean(el).attr('src') || '').trim();
      if (!src) return;
      try {
        const abs = new URL(src, res.finalUrl).toString();
        if (
          /^https?:\/\//i.test(abs) &&
          !/sprite|favicon|logo-icon|pixel|1x1|blank\.gif|data:/i.test(abs)
        ) {
          imageUrls.push(abs);
        }
      } catch {
        // ignore
      }
    });
  }

  const productServiceHints: string[] = [...jsonLdProducts];
  if (pageRel.isOfficialSource) {
    $clean('h1, h2, h3, li').each((_, el) => {
      const txt = normalizeText($clean(el).text());
      if (txt.length >= 4 && txt.length <= 90) {
        if (
          /(serviço|produto|cardápio|menu|soluç|especialidade|atendimento|plano|tratamento|curso|delivery|orçamento|catálogo)/i.test(
            txt
          ) ||
          $clean(el).is('h2, h3')
        ) {
          productServiceHints.push(txt);
        }
      }
    });
  }

  const phones =
    pageRel.relevance === 'CONFIRMADO'
      ? uniqueStrings([...telLinks, ...jsonLdPhones, ...(bodyText.match(PHONE_REGEX) || [])])
      : [];
  const cnpjs = uniqueStrings(bodyText.match(CNPJ_REGEX) || []).filter((c) =>
    isValidCnpjDigits(c.replace(/\D/g, ''))
  );
  const emails =
    pageRel.relevance === 'CONFIRMADO'
      ? uniqueStrings([...mailLinks, ...(bodyText.match(EMAIL_REGEX) || [])]).filter(
          (e) => !/example\.com|wixpress|sentry/i.test(e)
        )
      : [];

  const hoursSnippets =
    pageRel.relevance === 'CONFIRMADO'
      ? uniqueStrings([
          ...jsonLdHours,
          ...(bodyText.match(
            /(?:segunda|terça|quarta|quinta|sexta|sábado|domingo|seg\s*a\s*sex|horário\s+de\s+funcionamento)[^.]{5,90}(?:\d{1,2}[h:]\d{0,2})/gi
          ) || []),
        ])
      : [];

  return {
    url: res.finalUrl,
    engine: sourceEngine,
    status: 'accessible',
    httpStatus: res.status,
    relevance: pageRel.relevance,
    relevanceScore: pageRel.score,
    relevanceReason: pageRel.reason,
    isOfficialSource: pageRel.isOfficialSource,
    title: ogTitle || pageTitle,
    description: metaDescription,
    ogImage: pageRel.relevance === 'CONFIRMADO' ? ogImage : null,
    themeColors: uniqueStrings(themeColors).slice(0, 6),
    phones: phones.slice(0, 6),
    whatsappLinks: uniqueStrings(whatsappLinks).slice(0, 4),
    emails: emails.slice(0, 5),
    cnpjs: cnpjs.slice(0, 3),
    socialLinks: {
      instagram: uniqueStrings(instagram).slice(0, 3),
      facebook: uniqueStrings(facebook).slice(0, 3),
      tiktok: uniqueStrings(tiktok).slice(0, 2),
      linkedin: uniqueStrings(linkedin).slice(0, 2),
      youtube: uniqueStrings(youtube).slice(0, 2),
    },
    hoursSnippets: hoursSnippets.slice(0, 5),
    productServiceHints: uniqueStrings(productServiceHints).slice(0, 12),
    reviewSnippets: uniqueStrings(jsonLdReviews).slice(0, 5),
    imageUrls: uniqueStrings(imageUrls).slice(0, 8),
    textExcerpt: bodyText.slice(0, 2200),
    fetchedAt,
  };
}

export async function runModuleCExtract(
  moduleA: ModuleAOutput,
  moduleB: ModuleBOutput,
  extraUrls: string[] = []
): Promise<ModuleCOutput> {
  const identity = buildBusinessIdentity(moduleA);

  // Only extract URLs that passed Module B relevance filter (CONFIRMADO or PROVAVEL) + user supplements
  const candidatesMap = new Map<
    string,
    {
      url: string;
      engine: EngineId;
      score: number;
      relevance: RelevanceClassification;
      reason: string;
      isOfficialSource?: boolean;
    }
  >();

  for (const r of moduleB.results) {
    if (r.relevance !== 'CONFIRMADO' && r.relevance !== 'PROVAVEL') continue;
    const key = r.url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
    const prev = candidatesMap.get(key);
    if (!prev || r.relevanceScore > prev.score) {
      candidatesMap.set(key, {
        url: r.url,
        engine: r.engine,
        score: r.relevanceScore,
        relevance: r.relevance,
        reason: r.relevanceReason,
        isOfficialSource: r.isOfficialSource,
      });
    }
  }

  for (const u of extraUrls) {
    const clean = u.trim();
    if (!clean) continue;
    const key = clean.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
    candidatesMap.set(key, {
      url: clean,
      engine: 'user_supplement',
      score: 100,
      relevance: 'CONFIRMADO',
      reason: 'Link público fornecido pelo usuário.',
      isOfficialSource: true,
    });
  }

  const ordered = Array.from(candidatesMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 7);

  const settled = await Promise.allSettled(
    ordered.map((c) =>
      extractSinglePage(c.url, c.engine, identity, {
        relevance: c.relevance,
        score: c.score,
        reason: c.reason,
        isOfficialSource: c.isOfficialSource,
      })
    )
  );

  const extractedPages: ExtractedPageData[] = [];
  const blockedUrls: Array<{ url: string; reason: string }> = [];

  for (let i = 0; i < settled.length; i++) {
    const res = settled[i];
    if (res.status === 'fulfilled') {
      extractedPages.push(res.value);
      if (res.value.status !== 'accessible') {
        blockedUrls.push({
          url: res.value.url,
          reason: res.value.errorReason || 'Acesso bloqueado ou indisponível.',
        });
      }
    } else {
      blockedUrls.push({
        url: ordered[i].url,
        reason: String(res.reason),
      });
    }
  }

  // Only lookup CNPJs found on CONFIRMADO or PROVAVEL relevant sources, and validate Razão Social/Nome Fantasia against identity
  const snippetCnpjs = moduleB.results
    .filter((r) => r.relevance === 'CONFIRMADO' || r.relevance === 'PROVAVEL')
    .flatMap((r) => `${r.title} ${r.snippet}`.match(CNPJ_REGEX) || []);
  const pageCnpjs = extractedPages
    .filter((p) => p.relevance === 'CONFIRMADO' || p.relevance === 'PROVAVEL')
    .flatMap((p) => p.cnpjs);
  const candidateCnpjs = uniqueStrings([...pageCnpjs, ...snippetCnpjs]);

  let cnpjData: CnpjRegistryData | null = null;
  for (const cand of candidateCnpjs) {
    cnpjData = await lookupCnpjPublicRegistry(cand, identity);
    if (cnpjData) break;
  }

  return {
    extractedPages,
    cnpjData,
    blockedUrls,
  };
}
