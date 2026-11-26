import { useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';

interface FinalPromptViewProps {
  promptText: string;
  businessName: string;
}

export function FinalPromptView({ promptText, businessName }: FinalPromptViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for restricted clipboard contexts inside iframes
      const textarea = document.createElement('textarea');
      textarea.value = promptText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } finally {
        document.body.removeChild(textarea);
      }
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
                Entrega Final · Pronto para ChatGPT e Google AI Studio
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">
              Prompt Único Final de Construção
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Este prompt consolida os dados reais coletados e toda a arquitetura 3D definida. Copie o conteúdo integral para refinar no ChatGPT ou executar diretamente no Google AI Studio.
            </p>
            <div className="mt-2 flex items-center gap-3 font-mono text-xs text-slate-400 tabular-nums">
              <span>{wordCount} palavras</span>
              <span aria-hidden="true">·</span>
              <span>{charCount} caracteres</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              Baixar .md
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="vira-button-3d inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-500 px-6 py-3 text-sm font-bold text-slate-950 transition-transform hover:brightness-105 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  PROMPT COPIADO!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  COPIAR PROMPT DE CONSTRUÇÃO
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Full Prompt Code/Markdown Container */}
      <div className="rounded-2xl border border-slate-800 bg-[#05080F] p-4 sm:p-6 shadow-inner">
        <pre className="max-h-[70vh] overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200 sm:text-[13px]">
          {promptText}
        </pre>
      </div>
    </div>
  );
}
