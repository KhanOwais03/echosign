
export interface TranslationResult {
  id: string;
  timestamp: Date;
  text: string;
  audioData?: string;
}

export enum AppStatus {
  IDLE = 'IDLE',
  RECORDING = 'RECORDING',
  PROCESSING = 'PROCESSING',
  ERROR = 'ERROR'
}
