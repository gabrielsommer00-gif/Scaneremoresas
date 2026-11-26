import dns from 'node:dns/promises';
import net from 'node:net';

const PRIVATE_IPV4_RANGES: Array<[number, number]> = [
  [ipToInt('0.0.0.0'), ipToInt('0.255.255.255')],
  [ipToInt('10.0.0.0'), ipToInt('10.255.255.255')],
  [ipToInt('100.64.0.0'), ipToInt('100.127.255.255')],
  [ipToInt('127.0.0.0'), ipToInt('127.255.255.255')],
  [ipToInt('169.254.0.0'), ipToInt('169.254.255.255')],
  [ipToInt('172.16.0.0'), ipToInt('172.31.255.255')],
  [ipToInt('192.0.0.0'), ipToInt('192.0.0.255')],
  [ipToInt('192.168.0.0'), ipToInt('192.168.255.255')],
  [ipToInt('224.0.0.0'), ipToInt('255.255.255.255')],
];

function ipToInt(ip: string): number {
  return ip
    .split('.')
    .reduce((acc, octet) => ((acc << 8) | (parseInt(octet, 10) & 0xff)) >>> 0, 0);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleanIp = ip.replace(/^\[|\]$/g, '').toLowerCase();

  if (net.isIPv4(cleanIp)) {
    const val = ipToInt(cleanIp);
    return PRIVATE_IPV4_RANGES.some(([start, end]) => val >= start && val <= end);
  }

  if (net.isIPv6(cleanIp)) {
    if (cleanIp === '::1' || cleanIp === '::') return true;
    if (cleanIp.startsWith('::ffff:')) {
      const mapped = cleanIp.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) return true;
    if (cleanIp.startsWith('fe8') || cleanIp.startsWith('fe9') || cleanIp.startsWith('fea') || cleanIp.startsWith('feb')) {
      return true;
    }
    return false;
  }

  return true;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL inválida.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Protocolo não permitido: ${parsed.protocol}`);
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    throw new Error('Host interno ou reservado não permitido.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Endereço IP privado ou reservado não permitido.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Não foi possível resolver o domínio.');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Domínio aponta para endereço IP privado ou reservado.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('IP privado')) {
      throw err;
    }
    throw new Error(`Falha ao resolver DNS para ${host}`);
  }

  return parsed;
}

export type InputFormatKind =
  | 'share.google'
  | 'maps.app.goo.gl'
  | 'goo.gl/maps'
  | 'maps.google.com'
  | 'google.com/maps'
  | 'g.co'
  | 'google_search'
  | 'external_url'
  | 'text_or_name';

export interface ParsedUserInput {
  rawInput: string;
  extractedUrl: string | null;
  surroundingText: string;
  formatKind: InputFormatKind;
  formatLabel: string;
}

export function parseAndClassifyInput(rawInput: string): ParsedUserInput {
  const trimmed = rawInput.trim();
  const urlMatch = trimmed.match(/https?:\/\/[^\s<>"']+/i);
  let extractedUrl: string | null = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : null;

  // Handle domain without scheme like "share.google/abc" or "maps.app.goo.gl/xyz"
  if (!extractedUrl) {
    const bareDomainMatch = trimmed.match(
      /\b((?:share\.google|maps\.app\.goo\.gl|goo\.gl\/maps|g\.co|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps)\S*)/i
    );
    if (bareDomainMatch?.[1]) {
      extractedUrl = `https://${bareDomainMatch[1].replace(/[),.;]+$/, '')}`;
    }
  }

  const surroundingText = urlMatch
    ? trimmed.replace(urlMatch[0], '').trim()
    : extractedUrl
    ? ''
    : trimmed;

  if (!extractedUrl) {
    return {
      rawInput: trimmed,
      extractedUrl: null,
      surroundingText: trimmed,
      formatKind: 'text_or_name',
      formatLabel: 'Nome ou conteúdo copiado do Google',
    };
  }

  try {
    const parsed = new URL(extractedUrl);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (host === 'share.google' || host.endsWith('.share.google')) {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'share.google',
        formatLabel: 'Link compartilhado (share.google)',
      };
    }
    if (host === 'maps.app.goo.gl') {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'maps.app.goo.gl',
        formatLabel: 'Link curto do app Maps (maps.app.goo.gl)',
      };
    }
    if (host === 'goo.gl') {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'goo.gl/maps',
        formatLabel: 'Link curto Google (goo.gl)',
      };
    }
    if (host === 'g.co') {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'g.co',
        formatLabel: 'Link curto Google (g.co)',
      };
    }
    if (host.startsWith('maps.google.')) {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'maps.google.com',
        formatLabel: 'Link direto (maps.google.*)',
      };
    }
    if (/^(www\.)?google\.[a-z.]{2,10}$/i.test(host) && path.includes('/maps')) {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'google.com/maps',
        formatLabel: 'Link Google Maps (google.*/maps)',
      };
    }
    if (/^(www\.)?google\.[a-z.]{2,10}$/i.test(host)) {
      return {
        rawInput: trimmed,
        extractedUrl,
        surroundingText,
        formatKind: 'google_search',
        formatLabel: 'Link do Google / Pesquisa',
      };
    }

    return {
      rawInput: trimmed,
      extractedUrl,
      surroundingText,
      formatKind: 'external_url',
      formatLabel: `Link externo (${host})`,
    };
  } catch {
    return {
      rawInput: trimmed,
      extractedUrl: null,
      surroundingText: trimmed,
      formatKind: 'text_or_name',
      formatLabel: 'Nome ou conteúdo copiado',
    };
  }
}

export interface SafeFetchResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  redirectChain: string[];
  contentType: string;
  body: string;
  errorReason?: string;
}

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
  'Cache-Control': 'no-cache',
};

export async function safeFetch(
  targetUrl: string,
  options?: {
    timeoutMs?: number;
    maxRedirects?: number;
    maxBytes?: number;
    headers?: Record<string, string>;
  }
): Promise<SafeFetchResult> {
  const timeoutMs = options?.timeoutMs ?? 9000;
  const maxRedirects = options?.maxRedirects ?? 6;
  const maxBytes = options?.maxBytes ?? 2_000_000;

  let currentUrl = targetUrl.trim();
  const redirectChain: string[] = [currentUrl];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const safeParsed = await assertSafeExternalUrl(currentUrl);
      const res = await fetch(safeParsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          ...DEFAULT_HEADERS,
          ...(options?.headers ?? {}),
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return {
            ok: false,
            status: res.status,
            finalUrl: safeParsed.toString(),
            redirectChain,
            contentType: '',
            body: '',
            errorReason: `Redirecionamento HTTP ${res.status} sem destino.`,
          };
        }
        currentUrl = new URL(location, safeParsed).toString();
        redirectChain.push(currentUrl);
        continue;
      }

      const contentType = res.headers.get('content-type') ?? '';
      const reader = res.body?.getReader();
      let received = 0;
      const chunks: Uint8Array[] = [];

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (received > maxBytes) {
              chunks.push(value.slice(0, Math.max(0, value.byteLength - (received - maxBytes))));
              await reader.cancel();
              break;
            }
            chunks.push(value);
          }
        }
      }

      const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      const body = buffer.toString('utf-8');

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          finalUrl: safeParsed.toString(),
          redirectChain,
          contentType,
          body,
          errorReason: `HTTP ${res.status} ${res.statusText || 'Erro de acesso'}`,
        };
      }

      return {
        ok: true,
        status: res.status,
        finalUrl: safeParsed.toString(),
        redirectChain,
        contentType,
        body,
      };
    }

    return {
      ok: false,
      status: 0,
      finalUrl: currentUrl,
      redirectChain,
      contentType: '',
      body: '',
      errorReason: 'Limite máximo de redirecionamentos excedido.',
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s)`
          : err.message
        : 'Falha de conexão desconhecida';
    return {
      ok: false,
      status: 0,
      finalUrl: currentUrl,
      redirectChain,
      contentType: '',
      body: '',
      errorReason: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}
