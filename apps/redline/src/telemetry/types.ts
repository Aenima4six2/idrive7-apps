// Runtime contracts for the shared read-only diagnostic link and its numeric readers.
export interface DiagnosticLink {
  ready?: boolean;
  available?: boolean;
  init(): Promise<unknown>;
  wake(ecu: number): void;
}

export interface TwinEngine {
  known(): boolean;
  detect(): Promise<unknown>;
  on(): boolean;
}

export type Candidate = ({ did: string } | { obd: string }) & {
  ecu?: number;
  bytes?: number;
  at?: number;
  signed?: boolean;
  bit?: number;
  factor?: number;
  offset?: number;
  min?: number;
  max?: number;
  timeoutMs?: number;
};

export interface ReadingSource {
  diag: DiagnosticLink;
  pick: Record<string, number>;
  raws: Record<string, { why?: string; bytes?: string }>;
  key(candidate: Candidate): string;
  read(candidate: Candidate): Promise<number | null>;
  value(name: string, candidates: Candidate[]): Promise<number | null>;
}

export type TyreCorner = 'FL' | 'FR' | 'RL' | 'RR';
export type PressureUnit = 'bar' | 'psi' | 'kpa';
export type TyreSnapshot = Record<'p' | 'tgt' | 't', Partial<Record<TyreCorner, number | null>>>;
