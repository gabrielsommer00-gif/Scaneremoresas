import * as cheerio from 'cheerio';
import { ModuleAOutput } from '../../src/types/scanner.ts';
import { parseAndClassifyInput, safeFetch, SafeFetchResult } from '../utils/urlSafety.ts';

export class NeedsManualIdentificationError extends Error {
  public readonly detectedFormat: string;
  public readonly originalInput: string;
  public readonly resolvedUrl: string;
  public readonly reason: string;

  constructor(params: {
    detectedFormat: string;
    originalInput: string;
    resolvedUrl: string;
    reason: string;
  }) {
    super(params.reason);
    this.name = 'NeedsManualIdentificationError';
    this.detectedFormat = params.detectedFormat;
    this.originalInput = params.originalInput;
    this.resolvedUrl = params.resolvedUrl;
    this.reason = params.reason;
  }
}

function decodePlaceSlug(rawSlug: string): string {
  try {
    return decodeURIComponent(rawSlug.replace(/\+/g, ' ')).trim();
  } catch {
    return rawSlug.replace(/\+/g, ' ').trim();
  }
}

function unwrapConsentUrl(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    if (u.hostname.includes('consent.google.') && u.searchParams.has('continue')) {
      return u.searchParams.get('continue') || urlStr;
    }
    return urlStr;
  } catch {
    return urlStr;
  }
}

function parseCoordsFromUrl(urlStr: string): { lat: number; lng: number } | null {
  const atMatch = urlStr.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return { lat, lng };
  }
  const bangMatch = urlStr.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return { lat, lng };
  }
  const llMatch = urlStr.match(/[?&](?:ll|center)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (llMatch) {
    const lat = parseFloat(llMatch[1]);
    const lng = parseFloat(llMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return { lat, lng };
  }
  return null;
}

function extractNameFromUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    const placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
    if (placeMatch?.[1]) {
      return decodePlaceSlug(placeMatch[1]);
    }
    const searchMatch = parsed.pathname.match(/\/maps\/search\/([^/]+)/);
    if (searchMatch?.[1]) {
      return decodePlaceSlug(searchMatch[1]);
    }
    // Maps or Google Search query params (share.google frequently redirects to google.com/search?q=...)
    const q = parsed.searchParams.get('q') || parsed.searchParams.get('query');
    if (q && !/^https?:/i.test(q) && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(q.trim())) {
      return q.trim();
    }
    const destination = parsed.searchParams.get('destination');
    if (destination && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(destination.trim())) {
      return destination.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

function extractHtmlRedirectTarget(html: string, baseUrl: string): string | null {
  const $ = cheerio.load(html);

  // 1. Meta refresh
  const metaRefresh = $('meta[http-equiv="refresh" i]').attr('content');
  if (metaRefresh) {
    const m = metaRefresh.match(/url\s*=\s*['"]?([^'"\s;>]+)/i);
    if (m?.[1]) {
      try {
        return new URL(m[1], baseUrl).toString();
      } catch {
        // ignore
      }
    }
  }

  // 2. Embedded JS redirect or Google Maps / Search target inside share.google HTML
  const jsRedirectPatterns = [
    /window\.location(?:\.href)?\s*=\s*['"](https?:\/\/[^'"]+)['"]/i,
    /location\.replace\(\s*['"](https?:\/\/[^'"]+)['"]\s*\)/i,
    /['"](https:\/\/(?:www\.)?google\.[^'"\s]+\/maps\/[^'"\s]+)['"]/i,
    /['"](https:\/\/(?:www\.)?google\.[^'"\s]+\/search\?[^'"\s]+)['"]/i,
  ];
  for (const regex of jsRedirectPatterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      return match[1].replace(/\\u0026/g, '&').replace(/\\x26/g, '&');
    }
  }

  // 3. Canonical / og:url if pointing away from shortener
  const ogUrl = $('meta[property="og:url"]').attr('content')?.trim();
  const canonical = $('link[rel="canonical"]').attr('href')?.trim();
  const candidate = ogUrl || canonical;
  if (candidate && /^https?:\/\//i.test(candidate) && candidate !== baseUrl) {
    try {
      const candHost = new URL(candidate).hostname.toLowerCase();
      const baseHost = new URL(baseUrl).hostname.toLowerCase();
      if (candHost !== baseHost) {
        return candidate;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

function extractCityHint(addressOrTitle: string): string {
  if (!addressOrTitle) return '';
  const brMatch = addressOrTitle.match(/,\s*([^,\-\d]{3,40})\s*[-–]\s*([A-Z]{2})\b/);
  if (brMatch) return `${brMatch[1].trim()} ${brMatch[2].trim()}`;

  const parts = addressOrTitle
    .split(/[·,\n]/)
    .map((p) => p.trim())
    .filter((p) => p.length > 2 && !/^\d/.test(p));
  if (parts.length >= 2) {
    return parts[parts.length - 1].replace(/\d{5}-?\d{3}/g, '').trim();
  }
  return '';
}

function parseCluesFromTextBlock(textBlock: string): {
  nameHint: string;
  addressHint: string;
  ratingHint: string;
  categoryHint: string;
} {
  const lines = textBlock
    .split(/\r?\n|·/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  let nameHint = '';
  let addressHint = '';
  let ratingHint = '';
  let categoryHint = '';

  for (const line of lines) {
    if (!nameHint && !/^(rua|av\.|avenida|alameda|cep|https?:|tel:|horário)/i.test(line)) {
      const cleanedLine = line.replace(/\s*[-–]\s*Google\s*(Maps|Pesquisa|Search)?\s*$/i, '').trim();
      const splitAddr = cleanedLine.match(
        /^(.+?)\s+[-–]\s+((?:rua|av\.|avenida|alameda|travessa|praça|rodovia|estrada)\b.+)$/i
      );
      if (splitAddr) {
        nameHint = splitAddr[1].trim();
        if (!addressHint) addressHint = splitAddr[2].trim();
      } else {
        nameHint = cleanedLine;
      }
      continue;
    }
    if (!ratingHint && (/[★☆]/.test(line) || /^\d[.,]\d\s*(\(|avalia)/i.test(line))) {
      ratingHint = line;
      continue;
    }
    if (
      !addressHint &&
      /\d/.test(line) &&
      /(rua|av\.|avenida|alameda|travessa|praça|rodovia|estrada|bairro|cep|\d{5}-\d{3})/i.test(line)
    ) {
      addressHint = line;
      continue;
    }
    if (!categoryHint && line.length < 55 && !/\d{4,}/.test(line)) {
      categoryHint = line;
    }
  }

  return { nameHint, addressHint, ratingHint, categoryHint };
}

async function resolveWithHtmlRedirects(startUrl: string): Promise<{
  finalRes: SafeFetchResult;
  canonicalUrl: string;
  redirectChain: string[];
}> {
  const chain: string[] = [];
  let currentUrl = startUrl;
  let lastRes: SafeFetchResult = await safeFetch(currentUrl, { timeoutMs: 10000, maxRedirects: 8 });
  chain.push(...lastRes.redirectChain);

  for (let htmlHop = 0; htmlHop < 3; htmlHop++) {
    const unwrapped = unwrapConsentUrl(lastRes.finalUrl || currentUrl);
    if (unwrapped !== (lastRes.finalUrl || currentUrl)) {
      chain.push(unwrapped);
      currentUrl = unwrapped;
      lastRes = await safeFetch(currentUrl, { timeoutMs: 10000, maxRedirects: 8 });
      chain.push(...lastRes.redirectChain);
      continue;
    }

    if (lastRes.ok && lastRes.body) {
      const htmlTarget = extractHtmlRedirectTarget(lastRes.body, lastRes.finalUrl || currentUrl);
      if (htmlTarget && !chain.includes(htmlTarget)) {
        chain.push(htmlTarget);
        currentUrl = htmlTarget;
        lastRes = await safeFetch(currentUrl, { timeoutMs: 10000, maxRedirects: 8 });
        chain.push(...lastRes.redirectChain);
        continue;
      }
    }
    break;
  }

  const canonicalUrl = unwrapConsentUrl(lastRes.finalUrl || currentUrl);
  const dedupChain = Array.from(new Set(chain));

  return { finalRes: lastRes, canonicalUrl, redirectChain: dedupChain };
}

export async function runModuleAIdentify(
  rawInput: string,
  options?: {
    businessNameOverride?: string;
    copiedGoogleContent?: string;
  }
): Promise<ModuleAOutput> {
  const parsedInput = parseAndClassifyInput(rawInput);
  const manualName = options?.businessNameOverride?.trim() || '';
  const manualContent = options?.copiedGoogleContent?.trim() || '';

  const textCluesSource = [parsedInput.surroundingText, manualContent].filter(Boolean).join('\n');
  const textClues = parseCluesFromTextBlock(textCluesSource);

  let businessName = manualName || textClues.nameHint;
  let addressHint = textClues.addressHint;
  let categoryHint = textClues.categoryHint;
  let ratingHint = textClues.ratingHint;
  let reviewCountHint = '';
  let ogImage: string | null = null;
  let canonicalUrl = parsedInput.extractedUrl || '';
  let redirectChain: string[] = [];
  let coordinates: { lat: number; lng: number } | null = null;
  let mapsStatus: ModuleAOutput['mapsStatus'] = 'partial';
  let mapsNote = '';

  if (parsedInput.extractedUrl) {
    const { finalRes, canonicalUrl: resolvedUrl, redirectChain: chain } =
      await resolveWithHtmlRedirects(parsedInput.extractedUrl);

    canonicalUrl = resolvedUrl;
    redirectChain = chain;
    coordinates = parseCoordsFromUrl(canonicalUrl);

    const urlExtractedName = extractNameFromUrl(canonicalUrl);
    if (urlExtractedName && !manualName) {
      businessName = urlExtractedName;
    }

    if (finalRes.ok && finalRes.body) {
      const $ = cheerio.load(finalRes.body);
      const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
      const ogDesc = $('meta[property="og:description"]').attr('content')?.trim() || '';
      const metaDesc = $('meta[name="description"]').attr('content')?.trim() || '';
      const pageTitle = $('title').text().trim();
      const h1Text = $('h1').first().text().trim();
      const ogImg = $('meta[property="og:image"]').attr('content')?.trim() || null;

      if (ogImg && /^https?:\/\//i.test(ogImg) && !ogImg.includes('maps.gstatic.com/tactile')) {
        ogImage = ogImg;
      }

      const cleanTitleCandidate = (raw: string) =>
        raw
          .replace(/\s*[-–]\s*(Google\s*Maps|Pesquisa\s*Google|Google\s*Search|Google)\s*$/i, '')
          .trim();

      const ignoreGenericTitles =
        /^(google(\s*maps|\s*search|\s*pesquisa)?|share\.google|maps\.app\.goo\.gl|goo\.gl|g\.co|google\.com(\.br)?|compartilhar|share|before you continue|antes de continuar|redirecting|redirecionando)$/i;

      if (ogTitle && !ignoreGenericTitles.test(cleanTitleCandidate(ogTitle))) {
        const titleParts = cleanTitleCandidate(ogTitle)
          .split('·')
          .map((s) => s.trim())
          .filter(Boolean);
        if (titleParts[0] && !manualName && (!businessName || titleParts[0].length >= 2)) {
          businessName = titleParts[0];
        }
        if (titleParts.length > 1 && !addressHint) {
          addressHint = titleParts.slice(1).join(', ');
        }
      } else if (pageTitle && !ignoreGenericTitles.test(cleanTitleCandidate(pageTitle))) {
        const cleaned = cleanTitleCandidate(pageTitle);
        if (cleaned && !businessName) {
          businessName = cleaned;
        }
      } else if (h1Text && !ignoreGenericTitles.test(cleanTitleCandidate(h1Text)) && !businessName) {
        businessName = cleanTitleCandidate(h1Text);
      }

      const descCandidate = ogDesc || metaDesc;
      if (descCandidate) {
        const segments = descCandidate
          .split('·')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const seg of segments) {
          if (/[★☆]/.test(seg) || /^\d[.,]\d/.test(seg)) {
            if (!ratingHint) ratingHint = seg;
          } else if (/\d+\s*(avalia|review|coment)/i.test(seg)) {
            if (!reviewCountHint) reviewCountHint = seg;
          } else if (
            /\d/.test(seg) &&
            /(rua|av\.|avenida|alameda|travessa|praça|rodovia|estrada|st\.|street|rd\.|ave|cep|\d{5}-\d{3})/i.test(
              seg
            )
          ) {
            if (!addressHint) addressHint = seg;
          } else if (!categoryHint && seg.length < 60 && !/google/i.test(seg)) {
            categoryHint = seg;
          }
        }
      }

      if (!addressHint) {
        const addrMatch = finalRes.body.match(/"([^"]{10,120}\b\d{5}-\d{3}[^"]{0,40})"/);
        if (addrMatch?.[1]) {
          addressHint = addrMatch[1].replace(/\\u0026/g, '&').trim();
        }
      }

      if (businessName && (addressHint || coordinates || categoryHint)) {
        mapsStatus = 'success';
        mapsNote = `Formato ${parsedInput.formatLabel} resolvido com destino final e metadados identificados.`;
      } else if (businessName) {
        mapsStatus = 'partial';
        mapsNote = `Formato ${parsedInput.formatLabel} identificado (${businessName}); detalhes complementares serão coletados nos mecanismos independentes.`;
      } else {
        mapsStatus = 'blocked';
        mapsNote = `O link (${parsedInput.formatLabel}) respondeu sem título ou metadados da empresa sem JavaScript.`;
      }
    } else {
      mapsStatus = finalRes.status === 429 || finalRes.status === 403 ? 'blocked' : 'error';
      mapsNote =
        finalRes.errorReason ||
        `Não foi possível resolver automaticamente o destino do formato ${parsedInput.formatLabel}.`;
    }

    if (!businessName) {
      businessName = extractNameFromUrl(parsedInput.extractedUrl);
    }
  } else {
    // Direct search by company name or copied Google content
    mapsStatus = businessName ? 'partial' : 'error';
    mapsNote = 'Identificação iniciada diretamente pelo nome/conteúdo informado pelo usuário.';
    canonicalUrl = `https://www.google.com/maps/search/${encodeURIComponent(businessName || rawInput)}`;
  }

  if (!businessName) {
    throw new NeedsManualIdentificationError({
      detectedFormat: parsedInput.formatLabel,
      originalInput: parsedInput.rawInput,
      resolvedUrl: canonicalUrl || parsedInput.extractedUrl || '',
      reason:
        mapsNote ||
        'O link compartilhado não expôs o nome da empresa nos redirecionamentos ou metadados públicos.',
    });
  }

  const cityOrLocationHint = extractCityHint(addressHint || manualContent || businessName);

  return {
    inputUrl: parsedInput.extractedUrl || parsedInput.rawInput,
    canonicalUrl: canonicalUrl || parsedInput.extractedUrl || '',
    detectedFormat: parsedInput.formatLabel,
    redirectChain,
    businessName,
    cityOrLocationHint,
    addressHint,
    categoryHint,
    ratingHint,
    reviewCountHint,
    coordinates,
    ogImage,
    mapsStatus,
    mapsNote,
  };
}
