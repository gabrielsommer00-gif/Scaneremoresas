export type EngineId =
  | 'google_maps'
  | 'google_search'
  | 'bing_search'
  | 'brave_search'
  | 'duckduckgo_fallback'
  | 'web_extractor'
  | 'cnpj_registry'
  | 'user_supplement';

export type EngineStatus =
  | 'pending'
  | 'running'
  | 'success'
  | 'partial'
  | 'blocked'
  | 'error'
  | 'skipped';

export type PipelineStage =
  | 'idle'
  | 'module_a'
  | 'module_b'
  | 'module_c'
  | 'module_d'
  | 'module_e'
  | 'module_e_error'
  | 'completed'
  | 'error';

export interface EngineProgress {
  engine: EngineId;
  label: string;
  status: EngineStatus;
  detail: string;
  itemsFound: number;
}

export type RelevanceClassification =
  | 'CONFIRMADO'
  | 'PROVAVEL'
  | 'NAO_RELACIONADO'
  | 'DESCARTADO';

export interface SourceRecord {
  id: string;
  engine: EngineId;
  title: string;
  url: string;
  snippet: string;
  status: 'accessible' | 'blocked' | 'error';
  reason?: string;
  relevance: RelevanceClassification;
  relevanceScore: number;
  relevanceReason: string;
  isOfficialSource?: boolean;
  extractedSummary: string[];
  fetchedAt: string;
}

export interface ProvenanceItem<T = string> {
  value: T;
  sources: string[];
  engine: EngineId;
}

export interface DivergenceRecord {
  field: string;
  values: Array<{
    value: string;
    source: string;
  }>;
  note: string;
}

export interface ModuleAOutput {
  inputUrl: string;
  canonicalUrl: string;
  detectedFormat?: string;
  redirectChain?: string[];
  businessName: string;
  cityOrLocationHint: string;
  addressHint: string;
  categoryHint: string;
  ratingHint: string;
  reviewCountHint: string;
  coordinates: {
    lat: number;
    lng: number;
  } | null;
  ogImage: string | null;
  mapsStatus: EngineStatus;
  mapsNote: string;
}

export interface SearchResultItem {
  engine: EngineId;
  query: string;
  title: string;
  url: string;
  snippet: string;
  relevance: RelevanceClassification;
  relevanceScore: number;
  relevanceReason: string;
  isOfficialSource?: boolean;
}

export interface QueryExecutionRecord {
  query: string;
  engine: EngineId;
  rawCount: number;
  relevantCount: number;
  status: EngineStatus;
  note: string;
}

export interface ModuleBOutput {
  queriesExecuted: string[];
  queryHistory: QueryExecutionRecord[];
  results: SearchResultItem[];
  discardedResults: SearchResultItem[];
  engineStatuses: EngineProgress[];
}

export interface CnpjRegistryData {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  situacaoCadastral: string;
  atividadePrincipal: string;
  enderecoCompleto: string;
  telefone: string;
  email: string;
  abertura: string;
  sourceUrl: string;
}

export interface ExtractedPageData {
  url: string;
  engine: EngineId;
  status: 'accessible' | 'blocked' | 'error';
  httpStatus?: number;
  errorReason?: string;
  relevance: RelevanceClassification;
  relevanceScore: number;
  relevanceReason: string;
  isOfficialSource?: boolean;
  title: string;
  description: string;
  ogImage: string | null;
  themeColors: string[];
  phones: string[];
  whatsappLinks: string[];
  emails: string[];
  cnpjs: string[];
  socialLinks: {
    instagram: string[];
    facebook: string[];
    tiktok: string[];
    linkedin: string[];
    youtube: string[];
  };
  hoursSnippets: string[];
  productServiceHints: string[];
  reviewSnippets: string[];
  imageUrls: string[];
  textExcerpt: string;
  fetchedAt: string;
}

export interface ModuleCOutput {
  extractedPages: ExtractedPageData[];
  cnpjData: CnpjRegistryData | null;
  blockedUrls: Array<{
    url: string;
    reason: string;
  }>;
}

export interface ConsolidatedCompanyProfile {
  nomeComercial: ProvenanceItem[];
  endereco: ProvenanceItem[];
  telefones: ProvenanceItem[];
  whatsapp: ProvenanceItem[];
  horariosFuncionamento: ProvenanceItem[];
  localizacao: {
    texto: string;
    coordinates: { lat: number; lng: number } | null;
    mapsUrl: string;
  };
  cnpj: ProvenanceItem[];
  cnpjOficial: CnpjRegistryData | null;
  produtosEServicos: ProvenanceItem[];
  avaliacoesEComentarios: ProvenanceItem[];
  diferenciaisComerciais: ProvenanceItem[];
  instagram: ProvenanceItem[];
  facebook: ProvenanceItem[];
  siteOficial: ProvenanceItem[];
  outrasPaginas: ProvenanceItem[];
  fotografiasPublicas: ProvenanceItem[];
  identidadeVisualClues: {
    coresDetectadas: string[];
    observacoes: string[];
  };
  posicionamentoComercial: ProvenanceItem[];
}

export interface ConsolidatedDossier {
  generatedAt: string;
  moduleA: ModuleAOutput;
  moduleB: ModuleBOutput;
  moduleC: ModuleCOutput;
  company: ConsolidatedCompanyProfile;
  confirmedFields: string[];
  missingFields: string[];
  divergences: DivergenceRecord[];
  sources: SourceRecord[];
  blockedSources: Array<{
    url: string;
    engine: string;
    reason: string;
  }>;
  userSupplements: {
    additionalUrls: string[];
    manualNotes: string;
  };
}

export interface ColorSwatch {
  role: string;
  hex: string;
  rationale: string;
}

export interface ScreenSpec {
  screenNumber: string;
  name: string;
  route: string;
  objective: string;
  mainElements: string[];
  buttonsAndActions: string[];
  effects3DAndMotion: string;
}

export interface ReportSection {
  number: number;
  title: string;
  confirmedFacts: string[];
  proposedArchitecture: string;
  highlights: string[];
}

export interface ArchitecturalProposal {
  providerInfo: {
    providerName: string;
    model: string;
    generatedAt: string;
  };
  appConcept: {
    appNameSuggestion: string;
    tagline: string;
    objective: string;
    targetAudience: string;
    commercialSegment: string;
  };
  visualIdentity: {
    palette: ColorSwatch[];
    typography: {
      displayFont: string;
      bodyFont: string;
      monoFont: string;
      rationale: string;
    };
    style3DAndEffects: string;
  };
  screensArchitecture: ScreenSpec[];
  strategies: {
    whatsappStrategy: string;
    socialMediaStrategy: string;
    recommendedIntegrations: string[];
    commercialOpportunities: string[];
  };
  reportSections: ReportSection[];
  finalConstructionPrompt: string;
}

export interface FallbackInfo {
  detectedFormat: string;
  originalInput: string;
  resolvedUrl: string;
  reason: string;
}

export interface ScanStreamEvent {
  type: 'stage' | 'engine' | 'log' | 'dossier' | 'needs_fallback' | 'error';
  stage?: PipelineStage;
  progress?: number;
  message?: string;
  engine?: EngineProgress;
  dossier?: ConsolidatedDossier;
  fallbackInfo?: FallbackInfo;
  error?: string;
}
