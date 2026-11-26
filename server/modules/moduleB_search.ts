import * as cheerio from 'cheerio';
import {
  EngineId,
  EngineProgress,
  ModuleAOutput,
  ModuleBOutput,
  QueryExecutionRecord,
  SearchResultItem,
} from '../../src/types/scanner.ts';
import {
  buildBusinessIdentity,
  buildSmartBusinessQueries,
  evaluateRelevance,
} from '../utils/relevanceFilter.ts';
import { safeFetch } from '../utils/urlSafety.ts';

function isValidExternalHttpUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'www.google.com' ||
      h === 'google.com' ||
      h === 'accounts.google.com' ||
      h === 'support.google.com' ||
      h === 'policies.google.com' ||
      h === 'www.bing.com' ||
      h === 'bing.com' ||
      h === 'go.microsoft.com' ||
      h === 'search.brave.com' ||
      h === 'duckduckgo.com' ||
      h === 'html.duckduckgo.com'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeBingUrl(rawHref: string): string {
  try {
    const u = new URL(rawHref);
    if (u.hostname.endsWith('bing.com') && u.pathname.startsWith('/ck/a')) {
      const encoded = u.searchParams.get('u');
      if (encoded && encoded.startsWith('a1')) {
        const b64 = encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(b64, 'base64').toString('utf-8');
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
  } catch {
    // ignore
  }
  return rawHref;
}

function decodeDuckDuckGoUrl(rawHref: string): string {
  try {
    const normalized = rawHref.startsWith('//') ? `https:${rawHref}` : rawHref;
    const u = new URL(normalized);
    if (u.hostname.includes('duckduckgo.com') && u.searchParams.has('uddg')) {
      return u.searchParams.get('uddg') || rawHref;
    }
    return normalized;
  } catch {
    return rawHref;
  }
}

interface RawSearchHit {
  engine: EngineId;
  query: string;
  title: string;
  url: string;
  snippet: string;
}

interface SingleEngineQueryResult {
  query: string;
  engine: EngineId;
  status: EngineProgress['status'];
  detail: string;
  hits: RawSearchHit[];
}

async function searchGoogle(query: string): Promise<SingleEngineQueryResult> {
  const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&hl=pt-BR&gl=BR&num=10`;
  const res = await safeFetch(url, { timeoutMs: 8000 });

  if (!res.ok) {
    return {
      query,
      engine: 'google_search',
      status: res.status === 429 || res.status === 403 ? 'blocked' : 'error',
      detail: res.errorReason || `Google Search indisponível (HTTP ${res.status}).`,
      hits: [],
    };
  }

  if (
    res.finalUrl.includes('/sorry/') ||
    /unusual traffic|detected unusual|enablejs|captcha/i.test(res.body)
  ) {
    return {
      query,
      engine: 'google_search',
      status: 'blocked',
      detail: 'Google Search solicitou verificação anti-bot (CAPTCHA/JS).',
      hits: [],
    };
  }

  const $ = cheerio.load(res.body);
  const hits: RawSearchHit[] = [];

  $('div.g, div[data-sokoban-container]').each((_, el) => {
    const linkEl = $(el).find('a[href^="http"]').first();
    const rawHref = linkEl.attr('href') || '';
    const title = $(el).find('h3').first().text().trim() || linkEl.text().trim();
    const snippet =
      $(el).find('div[data-sncf], div.VwiC3b, span.aCOpRe').first().text().trim() || '';

    if (rawHref && title && isValidExternalHttpUrl(rawHref)) {
      hits.push({
        engine: 'google_search',
        query,
        title,
        url: rawHref,
        snippet,
      });
    }
  });

  if (hits.length === 0) {
    return {
      query,
      engine: 'google_search',
      status: 'blocked',
      detail: 'Google Search retornou HTML sem resultados orgânicos acessíveis sem JavaScript.',
      hits: [],
    };
  }

  return {
    query,
    engine: 'google_search',
    status: 'success',
    detail: `${hits.length} resultado(s) bruto(s) retornado(s).`,
    hits,
  };
}

async function searchBing(query: string): Promise<SingleEngineQueryResult> {
  const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=pt-BR&cc=BR&count=10`;
  const res = await safeFetch(url, { timeoutMs: 8500 });

  if (!res.ok) {
    return {
      query,
      engine: 'bing_search',
      status: res.status === 429 || res.status === 403 ? 'blocked' : 'error',
      detail: res.errorReason || `Bing Search indisponível (HTTP ${res.status}).`,
      hits: [],
    };
  }

  const $ = cheerio.load(res.body);
  const hits: RawSearchHit[] = [];

  $('li.b_algo').each((_, el) => {
    const anchor = $(el).find('h2 a').first();
    const rawHref = anchor.attr('href') || '';
    const decodedUrl = decodeBingUrl(rawHref);
    const title = anchor.text().trim();
    const snippet = $(el).find('.b_caption p, p.b_lineclamp2, p.b_lineclamp3').text().trim();

    if (decodedUrl && title && isValidExternalHttpUrl(decodedUrl)) {
      hits.push({
        engine: 'bing_search',
        query,
        title,
        url: decodedUrl,
        snippet,
      });
    }
  });

  if (hits.length === 0) {
    const blocked = /captcha|challenge|verify you are human/i.test(res.body);
    return {
      query,
      engine: 'bing_search',
      status: blocked ? 'blocked' : 'partial',
      detail: blocked
        ? 'Bing Search solicitou verificação anti-bot.'
        : 'Bing Search não retornou resultados orgânicos para esta consulta.',
      hits: [],
    };
  }

  return {
    query,
    engine: 'bing_search',
    status: 'success',
    detail: `${hits.length} resultado(s) bruto(s) retornado(s).`,
    hits,
  };
}

async function searchBrave(query: string): Promise<SingleEngineQueryResult> {
  const url = `https://search.brave.com/search?q=${encodeURIComponent(query)}&source=web`;
  const res = await safeFetch(url, { timeoutMs: 8500 });

  if (!res.ok) {
    return {
      query,
      engine: 'brave_search',
      status: res.status === 429 || res.status === 403 ? 'blocked' : 'error',
      detail: res.errorReason || `Brave Search indisponível (HTTP ${res.status}).`,
      hits: [],
    };
  }

  if (/PoW|captcha|rate limit|blocked/i.test(res.body) && res.body.length < 15000) {
    return {
      query,
      engine: 'brave_search',
      status: 'blocked',
      detail: 'Brave Search aplicou proteção anti-bot / limite de taxa.',
      hits: [],
    };
  }

  const $ = cheerio.load(res.body);
  const hits: RawSearchHit[] = [];

  $('div.snippet[data-type="web"], div[data-pos], div.fdb').each((_, el) => {
    const anchor = $(el).find('a[href^="http"]').first();
    const rawHref = anchor.attr('href') || '';
    const title =
      $(el).find('.title, .snippet-title, h2, h3').first().text().trim() || anchor.text().trim();
    const snippet =
      $(el).find('.snippet-description, .snippet-content, p').first().text().trim() || '';

    if (rawHref && title && isValidExternalHttpUrl(rawHref)) {
      hits.push({
        engine: 'brave_search',
        query,
        title,
        url: rawHref,
        snippet,
      });
    }
  });

  if (hits.length === 0) {
    return {
      query,
      engine: 'brave_search',
      status: 'blocked',
      detail: 'Brave Search não expôs resultados HTML parseáveis nesta requisição.',
      hits: [],
    };
  }

  return {
    query,
    engine: 'brave_search',
    status: 'success',
    detail: `${hits.length} resultado(s) bruto(s) retornado(s).`,
    hits,
  };
}

async function searchDuckDuckGoHtml(query: string): Promise<SingleEngineQueryResult> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=br-pt`;
  const res = await safeFetch(url, { timeoutMs: 8500 });

  if (!res.ok) {
    return {
      query,
      engine: 'duckduckgo_fallback',
      status: res.status === 429 || res.status === 403 ? 'blocked' : 'error',
      detail: res.errorReason || `DuckDuckGo HTML indisponível (HTTP ${res.status}).`,
      hits: [],
    };
  }

  const $ = cheerio.load(res.body);
  const hits: RawSearchHit[] = [];

  $('.result').each((_, el) => {
    const anchor = $(el).find('a.result__a').first();
    const rawHref = anchor.attr('href') || '';
    const decodedUrl = decodeDuckDuckGoUrl(rawHref);
    const title = anchor.text().trim();
    const snippet = $(el).find('.result__snippet').text().trim();

    if (decodedUrl && title && isValidExternalHttpUrl(decodedUrl)) {
      hits.push({
        engine: 'duckduckgo_fallback',
        query,
        title,
        url: decodedUrl,
        snippet,
      });
    }
  });

  if (hits.length === 0) {
    return {
      query,
      engine: 'duckduckgo_fallback',
      status: 'blocked',
      detail: 'DuckDuckGo HTML sem resultados parseáveis ou sob limite de taxa.',
      hits: [],
    };
  }

  return {
    query,
    engine: 'duckduckgo_fallback',
    status: 'success',
    detail: `${hits.length} resultado(s) bruto(s) retornado(s).`,
    hits,
  };
}

export async function runModuleBSearch(
  moduleA: ModuleAOutput,
  onEngineUpdate?: (progress: EngineProgress) => void
): Promise<ModuleBOutput> {
  const identity = buildBusinessIdentity(moduleA);
  if (!identity.rawName || identity.significantTokens.length === 0) {
    throw new Error('Nome comercial insuficiente para iniciar pesquisa direcionada.');
  }

  const queriesExecuted = buildSmartBusinessQueries(identity, moduleA);

  const engineLabels: Record<EngineId, string> = {
    google_maps: 'Google Maps / Share',
    google_search: 'Google Search',
    bing_search: 'Bing Search',
    brave_search: 'Brave Search',
    duckduckgo_fallback: 'DuckDuckGo HTML (Alternativo)',
    web_extractor: 'Extrator de Páginas',
    cnpj_registry: 'Receita / BrasilAPI CNPJ',
    user_supplement: 'Fontes Adicionais do Usuário',
  };

  const emit = (progress: EngineProgress) => {
    onEngineUpdate?.(progress);
  };

  emit({
    engine: 'google_search',
    label: engineLabels.google_search,
    status: 'running',
    detail: `Buscando "${identity.rawName}"...`,
    itemsFound: 0,
  });
  emit({
    engine: 'bing_search',
    label: engineLabels.bing_search,
    status: 'running',
    detail: `Executando ${queriesExecuted.length} consultas específicas para "${identity.rawName}"...`,
    itemsFound: 0,
  });
  emit({
    engine: 'brave_search',
    label: engineLabels.brave_search,
    status: 'running',
    detail: `Buscando "${identity.rawName}"...`,
    itemsFound: 0,
  });

  // Execute targeted queries across engines independently
  const [googleRuns, bingRuns, braveRuns] = await Promise.all([
    Promise.allSettled(queriesExecuted.slice(0, 3).map((q) => searchGoogle(q))),
    Promise.allSettled(queriesExecuted.map((q) => searchBing(q))),
    Promise.allSettled(queriesExecuted.slice(0, 3).map((q) => searchBrave(q))),
  ]);

  const queryHistory: QueryExecutionRecord[] = [];

  const evaluateEngineRuns = (
    engine: EngineId,
    settled: PromiseSettledResult<SingleEngineQueryResult>[]
  ): {
    progress: EngineProgress;
    relevant: SearchResultItem[];
    discarded: SearchResultItem[];
  } => {
    const relevant: SearchResultItem[] = [];
    const discarded: SearchResultItem[] = [];
    const failReasons: string[] = [];
    let rawTotal = 0;
    let hadHttpSuccess = false;
    let hadBlocked = false;

    for (const run of settled) {
      if (run.status !== 'fulfilled') {
        failReasons.push(String(run.reason));
        continue;
      }

      const val = run.value;
      rawTotal += val.hits.length;
      if (val.status === 'success') hadHttpSuccess = true;
      if (val.status === 'blocked') hadBlocked = true;
      if (val.status !== 'success') failReasons.push(val.detail);

      let queryRelevantCount = 0;
      for (const hit of val.hits) {
        const evalRes = evaluateRelevance(identity, {
          url: hit.url,
          title: hit.title,
          snippet: hit.snippet,
        });
        const item: SearchResultItem = {
          ...hit,
          relevance: evalRes.classification,
          relevanceScore: evalRes.score,
          relevanceReason: evalRes.reason,
          isOfficialSource: evalRes.isOfficialSource,
        };

        if (evalRes.classification === 'CONFIRMADO' || evalRes.classification === 'PROVAVEL') {
          relevant.push(item);
          queryRelevantCount++;
        } else {
          discarded.push(item);
        }
      }

      queryHistory.push({
        query: val.query,
        engine,
        rawCount: val.hits.length,
        relevantCount: queryRelevantCount,
        status:
          val.status === 'success' && queryRelevantCount === 0
            ? 'partial'
            : val.status,
        note:
          val.status === 'success' && queryRelevantCount === 0
            ? `${val.hits.length} resultado(s) descartado(s) pelo filtro de relevância.`
            : val.detail,
      });
    }

    // Never mark success purely on HTTP 200 if 0 relevant items passed the filter!
    let status: EngineProgress['status'];
    let detail: string;

    if (relevant.length > 0) {
      status = 'success';
      detail = `${relevant.length} resultado(s) relevante(s) para "${identity.rawName}" (${discarded.length} irrelevante(s) descartado(s)).`;
    } else if (hadHttpSuccess && rawTotal > 0) {
      status = 'partial';
      detail = `HTTP 200 recebido, mas os ${rawTotal} resultado(s) não tinham relação comprovada com "${identity.rawName}" e foram descartados.`;
    } else if (hadBlocked) {
      status = 'blocked';
      detail = failReasons[0] || 'Mecanismo bloqueou requisições automáticas.';
    } else {
      status = 'error';
      detail = failReasons[0] || 'Sem retorno útil deste mecanismo.';
    }

    return {
      progress: {
        engine,
        label: engineLabels[engine],
        status,
        detail,
        itemsFound: relevant.length,
      },
      relevant,
      discarded,
    };
  };

  const googleAgg = evaluateEngineRuns('google_search', googleRuns);
  const bingAgg = evaluateEngineRuns('bing_search', bingRuns);
  const braveAgg = evaluateEngineRuns('brave_search', braveRuns);

  emit(googleAgg.progress);
  emit(bingAgg.progress);
  emit(braveAgg.progress);

  const allRelevant: SearchResultItem[] = [
    ...googleAgg.relevant,
    ...bingAgg.relevant,
    ...braveAgg.relevant,
  ];
  const allDiscarded: SearchResultItem[] = [
    ...googleAgg.discarded,
    ...bingAgg.discarded,
    ...braveAgg.discarded,
  ];
  const engineStatuses: EngineProgress[] = [
    googleAgg.progress,
    bingAgg.progress,
    braveAgg.progress,
  ];

  // Run DuckDuckGo HTML fallback when primary engines returned too few relevant matches
  if (allRelevant.length < 4 || braveAgg.progress.status !== 'success') {
    emit({
      engine: 'duckduckgo_fallback',
      label: engineLabels.duckduckgo_fallback,
      status: 'running',
      detail: `Executando fallback público para "${identity.rawName}"...`,
      itemsFound: 0,
    });
    const ddgRuns = await Promise.allSettled(
      queriesExecuted.slice(0, 3).map((q) => searchDuckDuckGoHtml(q))
    );
    const ddgAgg = evaluateEngineRuns('duckduckgo_fallback', ddgRuns);
    emit(ddgAgg.progress);
    engineStatuses.push(ddgAgg.progress);
    allRelevant.push(...ddgAgg.relevant);
    allDiscarded.push(...ddgAgg.discarded);
  }

  // Deduplicate relevant results by normalized URL, keeping highest relevanceScore
  const dedupMap = new Map<string, SearchResultItem>();
  for (const item of allRelevant) {
    const norm = item.url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
    const prev = dedupMap.get(norm);
    if (!prev || item.relevanceScore > prev.relevanceScore) {
      dedupMap.set(norm, item);
    }
  }

  const dedupDiscardedMap = new Map<string, SearchResultItem>();
  for (const item of allDiscarded) {
    const norm = item.url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
    if (!dedupMap.has(norm) && !dedupDiscardedMap.has(norm)) {
      dedupDiscardedMap.set(norm, item);
    }
  }

  const results = Array.from(dedupMap.values()).sort(
    (a, b) => b.relevanceScore - a.relevanceScore
  );

  return {
    queriesExecuted,
    queryHistory,
    results,
    discardedResults: Array.from(dedupDiscardedMap.values()).slice(0, 20),
    engineStatuses,
  };
}
