import { motion } from 'motion/react';
import { PipelineStage } from '../types/scanner';

interface Scanner3DStageProps {
  stage: PipelineStage;
  progress: number;
  businessName?: string;
}

const STAGE_TITLES: Record<PipelineStage, string> = {
  idle: 'Pronto para escanear',
  module_a: 'Módulo A · Identificação Maps',
  module_b: 'Módulo B · Busca Multi-Mecanismo',
  module_c: 'Módulo C · Extração Pública',
  module_d: 'Módulo D · Consolidação',
  module_e: 'Módulo E · Arquitetura IA',
  module_e_error: 'Módulo E · Falha Temporária na IA',
  completed: 'Projeto Arquitetônico Concluído',
  error: 'Falha no Processamento',
};

export function Scanner3DStage({ stage, progress, businessName }: Scanner3DStageProps) {
  const isScanning =
    stage === 'module_a' ||
    stage === 'module_b' ||
    stage === 'module_c' ||
    stage === 'module_d' ||
    stage === 'module_e';

  return (
    <div className="vira-stage-3d relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0B1220] p-5 sm:p-6">
      {/* Subtle architectural perspective grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.14) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          transform: 'perspective(500px) rotateX(48deg) scale(1.25) translateY(-12%)',
          transformOrigin: 'center top',
        }}
      />

      <div className="relative z-10 flex flex-col items-center justify-between gap-5 sm:flex-row">
        {/* 3D Isometric Wireframe Cube / Scanner Core */}
        <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
          <motion.div
            animate={
              isScanning
                ? { rotateY: [0, 360], rotateX: [18, 28, 18] }
                : { rotateY: 28, rotateX: 22 }
            }
            transition={
              isScanning
                ? { duration: 7, repeat: Infinity, ease: 'linear' }
                : { duration: 0.4, ease: [0.16, 1, 0.3, 1] }
            }
            style={{ transformStyle: 'preserve-3d' }}
            className="relative h-16 w-16"
          >
            {/* Front & Back & Side Isometric Planes */}
            <div
              className="absolute inset-0 rounded-xl border border-cyan-400/60 bg-cyan-500/10"
              style={{ transform: 'translateZ(32px)' }}
            />
            <div
              className="absolute inset-0 rounded-xl border border-sky-400/40 bg-sky-500/5"
              style={{ transform: 'translateZ(-32px) rotateY(180deg)' }}
            />
            <div
              className="absolute inset-0 rounded-xl border border-cyan-300/45 bg-cyan-400/5"
              style={{ transform: 'rotateY(90deg) translateZ(32px)' }}
            />
            <div
              className="absolute inset-0 rounded-xl border border-sky-300/40 bg-sky-400/5"
              style={{ transform: 'rotateY(-90deg) translateZ(32px)' }}
            />
          </motion.div>

          {/* Horizontal laser scan sweep only while active */}
          {isScanning && (
            <motion.div
              aria-hidden="true"
              animate={{ y: [-28, 28, -28], opacity: [0.35, 0.9, 0.35] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute left-2 right-2 h-0.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.9)]"
            />
          )}
        </div>

        <div className="flex-1 text-center sm:text-left">
          <p className="text-xs font-medium tracking-wide text-cyan-300">
            {STAGE_TITLES[stage]}
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold text-white sm:text-xl">
            {businessName || 'Arquitetura de Aplicativo Comercial'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            {stage === 'idle' &&
              'Módulos A–D coletam dados reais sem IA. O Módulo E (Gemini) entra somente na etapa final.'}
            {stage === 'module_a' && 'Resolvendo link do Google Maps e metadados públicos da empresa.'}
            {stage === 'module_b' &&
              'Consultando Google Search, Bing Search e Brave Search com foco exclusivo na empresa.'}
            {stage === 'module_c' &&
              'Extraindo contatos, redes, horários, fotos e CNPJ das páginas públicas relevantes.'}
            {stage === 'module_d' &&
              'Consolidando somente fontes confirmadas e separando descartes irrelevantes.'}
            {stage === 'module_e' &&
              'Interpretando o dossiê verificado para criar o relatório e o prompt final de construção.'}
            {stage === 'module_e_error' &&
              'Os dados coletados nos Módulos A–D foram preservados. Você pode tentar gerar apenas o Módulo E novamente.'}
            {stage === 'completed' &&
              'Dossiê independente, relatório arquitetônico em 15 seções e prompt final prontos.'}
            {stage === 'error' &&
              'Verifique a URL informada ou utilize a pesquisa por nome/conteúdo copiado.'}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-center sm:items-end">
          <span className="font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            {progress}%
          </span>
          <span className="mt-0.5 text-xs text-slate-400">
            {stage === 'module_e'
              ? 'Etapa IA Final'
              : stage === 'module_e_error'
              ? 'Módulos A–D OK'
              : stage === 'completed'
              ? 'Finalizado'
              : 'Pipeline'}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="relative z-10 mt-5 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-teal-300 transition-[width] duration-300 ease-out"
          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
        />
      </div>
    </div>
  );
}
