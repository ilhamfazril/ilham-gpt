export type ChatMode = 'chat' | 'analyst' | 'research' | 'writer' | 'coder';
export type ReasoningDepth = 'fast' | 'deep';
export type ChartKind = 'bar' | 'line' | 'area' | 'donut';

export interface ChatSource {
  title: string;
  uri: string;
}

export interface ChartDataPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

export interface ChartDatasetQuery {
  dateFrom?: string;
  dateTo?: string;
  weekNumber?: number;
  lastNDays?: number;
  firstNDays?: number;
  filterColumn?: string;
  filterValue?: string;
  granularity?: 'day' | 'week' | 'month';
}

export interface ChartSpec {
  title: string;
  subtitle?: string;
  chartType: ChartKind;
  xLabel?: string;
  yLabel?: string;
  unit?: string;
  data: ChartDataPoint[];
  datasetQuery?: ChartDatasetQuery;
}

export interface TableTransformSpec {
  trimWhitespace?: boolean;
  dropEmptyRows?: boolean;
  dedupe?: boolean;
  filterContains?: {
    column: string;
    value: string;
  };
  sortBy?: {
    column: string;
    direction: 'asc' | 'desc';
  };
  renameColumns?: Record<string, string>;
}

export interface CanvasArtifact {
  id: string;
  kind: 'chart' | 'table' | 'table_transform' | 'code' | 'report';
  title: string;
  summary?: string;
  chart?: ChartSpec;
  code?: {
    language: string;
    content: string;
  };
  reportMarkdown?: string;
  table?: {
    columns: string[];
    rows: Record<string, unknown>[];
  };
  tableTransform?: TableTransformSpec;
}

export interface ColumnStat {
  name: string;
  type: 'numeric' | 'date' | 'categorical';
  nonNullCount: number;
  nullCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  topValues?: { value: string; count: number }[];
}

export interface DatasetAnalysis {
  id: string;
  name: string;
  rowCount: number;
  columns: ColumnStat[];
  sampleRows: Record<string, unknown>[];
  allRows: Record<string, unknown>[];
  recommendedChart?: ChartSpec;
  sourceUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: ChatMode;
  sources?: ChatSource[];
  canvas?: CanvasArtifact;
  datasetName?: string;
  attachmentPreview?: {
    name: string;
    mimeType: string;
    dataUrl: string;
  };
  statusNote?: string;
  webSearchDegraded?: boolean;
  createdAt: string;
  isStreaming?: boolean;
  error?: string;
}

export interface ConversationItem {
  id: string;
  dbId?: number;
  title: string;
  mode: ChatMode;
  messages: ChatMessage[];
  dataset?: DatasetAnalysis | null;
  updatedAt: string;
}

export interface ConnectorRecord {
  id: number;
  name: string;
  type: 'rest_api' | 'webhook';
  endpointUrl: string;
  lastStatus: string | null;
  createdAt: string;
}
