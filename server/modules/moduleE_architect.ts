import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ArchitecturalProposal,
  ConsolidatedDossier,
} from '../../src/types/scanner.ts';

export interface AIArchitectProvider {
  readonly providerName: string;
  readonly modelName: string;
  generateArchitecture(dossier: ConsolidatedDossier): Promise<ArchitecturalProposal>;
}

function summarizeDossierForPrompt(dossier: ConsolidatedDossier): string {
  const { moduleA, company, confirmedFields, missingFields, divergences, sources, blockedSources, userSupplements } =
    dossier;

  const compactPages = dossier.moduleC.extractedPages
    .filter((p) => p.status === 'accessible' && p.relevance === 'CONFIRMADO')
    .slice(0, 5)
    .map((p) => ({
      url: p.url,
      title: p.title,
      description: p.description,
      excerpt: p.textExcerpt.slice(0, 700),
    }));

  const payload = {
    identificacaoInicialMaps: {
      nome: moduleA.businessName,
      urlCanonica: moduleA.canonicalUrl,
      enderecoPista: moduleA.addressHint,
      categoriaPista: moduleA.categoryHint,
      avaliacaoPista: moduleA.ratingHint,
      contagemAvaliacoesPista: moduleA.reviewCountHint,
      coordenadas: moduleA.coordinates,
      statusMaps: moduleA.mapsNote,
    },
    dadosConsolidadosComOrigem: {
      nomeComercial: company.nomeComercial,
      endereco: company.endereco,
      telefones: company.telefones,
      whatsapp: company.whatsapp,
      horariosFuncionamento: company.horariosFuncionamento,
      localizacao: company.localizacao,
      cnpj: company.cnpj,
      cnpjOficialBrasilAPI: company.cnpjOficial,
      produtosEServicos: company.produtosEServicos.slice(0, 20),
      avaliacoesEComentarios: company.avaliacoesEComentarios.slice(0, 10),
      diferenciaisComerciais: company.diferenciaisComerciais,
      instagram: company.instagram,
      facebook: company.facebook,
      siteOficial: company.siteOficial,
      outrasPaginas: company.outrasPaginas.slice(0, 10),
      fotografiasPublicas: company.fotografiasPublicas.slice(0, 8),
      identidadeVisualClues: company.identidadeVisualClues,
      posicionamentoComercial: company.posicionamentoComercial.slice(0, 8),
    },
    camposConfirmados: confirmedFields,
    camposNaoEncontrados: missingFields,
    divergenciasDetectadas: divergences,
    fontesConsultadas: sources
      .filter((s) => s.relevance === 'CONFIRMADO' || s.relevance === 'PROVAVEL')
      .slice(0, 20)
      .map((s) => ({
        engine: s.engine,
        title: s.title,
        url: s.url,
        status: s.status,
        relevance: s.relevance,
        reason: s.reason,
      })),
    fontesBloqueadasOuIndisponiveis: blockedSources,
    conteudoExtraidoPaginas: compactPages,
    complementosDoUsuario: userSupplements,
  };

  return JSON.stringify(payload, null, 2);
}

export class GeminiArchitectProvider implements AIArchitectProvider {
  public readonly providerName = 'Google Gemini';
  public readonly modelName = 'gemini-4-hydrogen';

  public async generateArchitecture(
    dossier: ConsolidatedDossier
  ): Promise<ArchitecturalProposal> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'Chave GEMINI_API_KEY não configurada no servidor. Verifique o painel Settings > Secrets.'
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `Você é o módulo de Inteligência Artificial (Módulo E) do sistema VIRA SCANNER 3D.
Atue simultaneamente como: Arquiteto de Aplicativos, Designer UI/UX, Diretor de Arte, Especialista em Identidade Visual, Estrategista Comercial e Especialista em Experiência Mobile.

REGRAS CRÍTICAS E INVIOLÁVEIS:
1. Você NÃO realiza pesquisas externas. Você interpreta EXCLUSIVAMENTE o dossiê JSON coletado pelos módulos independentes (A, B, C e D).
2. NUNCA invente fatos comerciais sobre a empresa (não invente CNPJ, telefone, WhatsApp, endereço, preços, horários, avaliações ou URLs que não estejam no dossiê).
3. Se uma informação não estiver no dossiê, declare explicitamente como "Não encontrado nas fontes consultadas" na seção 6 e nos campos ` + '`confirmedFacts`' + `.
4. Diferencie sempre e com total clareza o que são FATOS CONFIRMADOS (com links reais das fontes) do que são PROPOSTAS E SUGESTÕES CRIATIVAS de arquitetura e design.
5. Você NÃO deve construir o código do aplicativo agora; seu produto final é exclusivamente o Relatório Arquitetônico Completo em 15 seções e UM ÚNICO PROMPT FINAL DE CONSTRUÇÃO extremamente detalhado, pronto para ser copiado e colado no ChatGPT para refinamento e posterior execução no Google AI Studio.
6. O design proposto para o aplicativo da empresa deve seguir estética premium, tecnológica e tridimensional (profundidade 3D, sombras realistas, botões arredondados, micro-animações sofisticadas, mobile-first), porém perfeitamente adaptado ao segmento comercial real da empresa analisada.
7. Idioma obrigatório: Português do Brasil (PT-BR).`;

    const prompt = `Analise o dossiê consolidado abaixo e gere o projeto arquitetônico completo em 15 seções + o Prompt Final de Construção único.

Certifique-se de que:
- ` + '`reportSections`' + ` contenha EXATAMENTE as 15 seções numeradas de 1 a 15 com estes títulos exatos:
  1. Identificação da empresa
  2. Informações comerciais encontradas
  3. Produtos e serviços
  4. Presença digital
  5. Fontes pesquisadas
  6. Informações não encontradas
  7. Análise comercial
  8. Conceito do aplicativo
  9. Identidade visual proposta
  10. Arquitetura completa das telas
  11. Funcionalidades
  12. Experiência do usuário
  13. Integrações recomendadas
  14. Direção de arte
  15. Recomendações técnicas
- Em cada seção, liste os fatos confirmados com fontes reais em ` + '`confirmedFacts`' + ` (ou array vazio quando for puramente propositiva/não encontrada) e escreva a análise/proposta detalhada em ` + '`proposedArchitecture`' + `.
- Em ` + '`screensArchitecture`' + `, especifique de 5 a 7 telas completas do aplicativo comercial proposto (Início/Vitrine 3D, Catálogo/Serviços, Detalhes/Orçamento, Agendamento ou Pedido, Sobre/Localização no Maps, Contato/WhatsApp, etc., adaptadas ao ramo real da empresa).
- Em ` + '`finalConstructionPrompt`' + `, crie UM ÚNICO PROMPT COMPLETO, auto-contido e altamente estruturado (em formato Markdown limpo pronto para colar no ChatGPT e depois gerar no Google AI Studio), contendo:
  * Todas as informações reais e verificadas da empresa (com aviso explícito dos campos não encontrados para preencher antes do deploy)
  * Conceito e objetivo do app
  * Identidade visual completa com códigos HEX exatos e tipografia
  * Arquitetura completa de todas as telas e fluxo de navegação
  * Descrição detalhada de botões, formulários, interações e regras de negócio
  * Direção de arte 3D, sombras, bordas, animações e responsividade mobile-first
  * Integrações recomendadas (WhatsApp com link real se encontrado ou placeholder claramente marcado, Google Maps, redes sociais)
  * Requisitos técnicos de implementação (React + TypeScript + Tailwind CSS, acessibilidade, performance).

DOSSIÊ COLETADO (MÓDULOS A–D):
${summarizeDossierForPrompt(dossier)}`;

    let response;
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: this.modelName,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                appConcept: {
                  type: Type.OBJECT,
                  properties: {
                    appNameSuggestion: { type: Type.STRING },
                    tagline: { type: Type.STRING },
                    objective: { type: Type.STRING },
                    targetAudience: { type: Type.STRING },
                    commercialSegment: { type: Type.STRING },
                  },
                  required: [
                    'appNameSuggestion',
                    'tagline',
                    'objective',
                    'targetAudience',
                    'commercialSegment',
                  ],
                },
                visualIdentity: {
                  type: Type.OBJECT,
                  properties: {
                    palette: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          role: { type: Type.STRING },
                          hex: { type: Type.STRING },
                          rationale: { type: Type.STRING },
                        },
                        required: ['role', 'hex', 'rationale'],
                      },
                    },
                    typography: {
                      type: Type.OBJECT,
                      properties: {
                        displayFont: { type: Type.STRING },
                        bodyFont: { type: Type.STRING },
                        monoFont: { type: Type.STRING },
                        rationale: { type: Type.STRING },
                      },
                      required: ['displayFont', 'bodyFont', 'monoFont', 'rationale'],
                    },
                    style3DAndEffects: { type: Type.STRING },
                  },
                  required: ['palette', 'typography', 'style3DAndEffects'],
                },
                screensArchitecture: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      screenNumber: { type: Type.STRING },
                      name: { type: Type.STRING },
                      route: { type: Type.STRING },
                      objective: { type: Type.STRING },
                      mainElements: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      buttonsAndActions: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      effects3DAndMotion: { type: Type.STRING },
                    },
                    required: [
                      'screenNumber',
                      'name',
                      'route',
                      'objective',
                      'mainElements',
                      'buttonsAndActions',
                      'effects3DAndMotion',
                    ],
                  },
                },
                strategies: {
                  type: Type.OBJECT,
                  properties: {
                    whatsappStrategy: { type: Type.STRING },
                    socialMediaStrategy: { type: Type.STRING },
                    recommendedIntegrations: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    commercialOpportunities: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    'whatsappStrategy',
                    'socialMediaStrategy',
                    'recommendedIntegrations',
                    'commercialOpportunities',
                  ],
                },
                reportSections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      number: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      confirmedFacts: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      proposedArchitecture: { type: Type.STRING },
                      highlights: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: [
                      'number',
                      'title',
                      'confirmedFacts',
                      'proposedArchitecture',
                      'highlights',
                    ],
                  },
                },
                finalConstructionPrompt: { type: Type.STRING },
              },
              required: [
                'appConcept',
                'visualIdentity',
                'screensArchitecture',
                'strategies',
                'reportSections',
                'finalConstructionPrompt',
              ],
            },
          },
        });
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = /503|UNAVAILABLE|overloaded|429|RESOURCE_EXHAUSTED/i.test(msg);
        if (attempt < maxAttempts && isTransient) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (/503|UNAVAILABLE|overloaded/i.test(msg)) {
          throw new Error(
            'Erro 503 no Gemini: serviço temporariamente sobrecarregado. Todos os dados coletados da empresa foram preservados — clique em "Tentar Novamente Módulo E".'
          );
        }
        throw err;
      }
    }

    const rawText = (response?.text ?? '').trim();
    if (!rawText) {
      throw new Error('O modelo Gemini retornou uma resposta vazia.');
    }

    let parsed: Omit<ArchitecturalProposal, 'providerInfo'>;
    try {
      parsed = JSON.parse(rawText) as Omit<ArchitecturalProposal, 'providerInfo'>;
    } catch {
      throw new Error('Falha ao interpretar o JSON estruturado retornado pela IA.');
    }

    return {
      providerInfo: {
        providerName: this.providerName,
        model: this.modelName,
        generatedAt: new Date().toISOString(),
      },
      ...parsed,
    };
  }
}

export function getAIArchitectProvider(): AIArchitectProvider {
  // Ponto único de troca futura para outros provedores de IA sem alterar os módulos A–D
  return new GeminiArchitectProvider();
}
