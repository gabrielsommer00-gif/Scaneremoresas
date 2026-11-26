import { ReactNode, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  HelpCircle,
  Image as ImageIcon,
  MinusCircle,
  ShieldAlert,
} from 'lucide-react';
import {
  ChapterMeta,
  InfoStatus,
  isSafeHttpUrl,
  MissingFieldStatus,
  StructuredProseItem,
} from '../../utils/reportFormatter';

export async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      const ok = document.execCommand('copy');
      return ok;
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }
}

export function StatusIndicator({ status }: { status: InfoStatus }) {
  switch (status) {
    case 'CONFIRMADO':
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          CONFIRMADO
        </span>
      );
    case 'PROVAVEL':
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
          PROVÁVEL
        </span>
      );
    case 'PROPOSTA':
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300 whitespace-nowrap shrink-0">
          <Compass className="h-3.5 w-3.5 shrink-0" />
          PROPOSTA
        </span>
      );
    case 'PENDENTE':
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          PENDENTE
        </span>
      );
    case 'NAO_ENCONTRADO':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 whitespace-nowrap shrink-0">
          <MinusCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          NÃO ENCONTRADO
        </span>
      );
  }
}

export function MissingStatusIndicator({ status }: { status: MissingFieldStatus }) {
  switch (status) {
    case 'Acesso bloqueado':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 whitespace-nowrap shrink-0">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          Acesso bloqueado
        </span>
      );
    case 'Aguardando confirmação':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          Aguardando confirmação
        </span>
      );
    case 'Não aplicável':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 whitespace-nowrap shrink-0">
          <MinusCircle className="h-3.5 w-3.5 shrink-0" />
          Não aplicável
        </span>
      );
    case 'Não encontrado':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 whitespace-nowrap shrink-0">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          Não encontrado
        </span>
      );
  }
}

export function CopyLinkButton({
  url,
  label = 'Copiar link',
  compact = false,
}: {
  url: string;
  label?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextWithFallback(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copiar: ${url}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 whitespace-nowrap shrink-0 ${
        compact ? 'min-h-[30px] px-2.5 py-1' : 'min-h-[34px] px-3 py-1'
      }`}
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-400 shrink-0" />
          <span className="text-emerald-300">Copiado</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3 opacity-75 shrink-0" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function SafeExternalLink({
  url,
  label,
  className = '',
}: {
  url: string;
  label?: string;
  className?: string;
}) {
  if (!isSafeHttpUrl(url)) {
    return <span className={`text-slate-300 break-all ${className}`}>{label || url}</span>;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex max-w-full items-center gap-1.5 text-cyan-300 hover:underline ${className}`}
    >
      <span className="truncate">{label || url}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
    </a>
  );
}

export function StructuredProseList({
  items,
  emptyFallback = 'Nenhum detalhamento adicional registrado.',
}: {
  items: StructuredProseItem[];
  emptyFallback?: string;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-slate-400">{emptyFallback}</p>;
  }

  return (
    <ul className="space-y-2.5">
      {items.map((item, idx) => (
        <li
          key={idx}
          className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-200"
        >
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400/70" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            {item.label ? (
              <>
                <strong className="font-semibold text-white">{item.label}: </strong>
                <span className="text-slate-300">{item.text}</span>
              </>
            ) : (
              <span className="text-slate-300">{item.text}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SubCategoryBlock({
  title,
  status,
  subtitle,
  children,
}: {
  title: string;
  status?: InfoStatus;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-800/80 bg-slate-900/55 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="min-w-0">
          <h4 className="font-display text-sm font-semibold text-white">{title}</h4>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {status && <StatusIndicator status={status} />}
      </div>
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

export function ChapterAccordion({
  chapter,
  isExpanded,
  onToggle,
  onCopySection,
  copied,
  summaryHint,
  children,
}: {
  chapter: ChapterMeta;
  isExpanded: boolean;
  onToggle: () => void;
  onCopySection: () => void;
  copied: boolean;
  summaryHint?: string;
  children: ReactNode;
}) {
  const bodyId = `${chapter.anchorId}-body`;

  return (
    <article
      id={chapter.anchorId}
      className="vira-card-3d scroll-mt-20 rounded-2xl border border-slate-800/85 overflow-hidden"
    >
      <header className="flex flex-col gap-3 border-b border-slate-800/80 bg-slate-900/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          className="group flex min-w-0 flex-1 items-start gap-3.5 text-left focus-visible:outline-none"
        >
          <span className="mt-0.5 font-mono text-sm font-bold text-cyan-300 tabular-nums shrink-0">
            {chapter.code}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base font-bold tracking-tight text-white transition-colors group-hover:text-cyan-200 sm:text-lg">
              {chapter.title}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>{chapter.nature}</span>
              {summaryHint && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-300">{summaryHint}</span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={onCopySection}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-700/90 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Seção Copiada</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-400" />
                <span>Copiar Seção</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-controls={bodyId}
            aria-label={isExpanded ? `Recolher capítulo ${chapter.code}` : `Expandir capítulo ${chapter.code}`}
            className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white whitespace-nowrap shrink-0"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="h-4 w-4" />
                <span>Recolher</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                <span>Expandir</span>
              </>
            )}
          </button>
        </div>
      </header>

      <div id={bodyId} hidden={!isExpanded} className="p-5 sm:p-6 space-y-5">
        {children}
      </div>
    </article>
  );
}

export function ReportPhotoTile({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60">
      {failed ? (
        <div className="flex aspect-[4/3] flex-col items-center justify-center p-3 text-center">
          <ImageIcon className="h-5 w-5 text-slate-500" />
          <span className="mt-1.5 text-[11px] text-slate-400">
            Pré-visualização protegida pela origem
          </span>
        </div>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block aspect-[4/3] overflow-hidden bg-slate-900"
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
      )}
      <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 px-3 py-2">
        <SafeExternalLink url={url} label="Abrir imagem" className="text-[11px]" />
        <CopyLinkButton url={url} label="Copiar link" compact />
      </div>
    </div>
  );
}
