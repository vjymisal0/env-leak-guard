export interface SecretFinding {
  ruleId: string;
  ruleName: string;
  category: string;
  severity: 'critical' | 'high' | 'medium';
  file: string;
  line: number;
  column: number;
  maskedMatch: string;
  /** The trimmed source line, with every detected secret masked. */
  preview: string;
}

export interface ScanOptions {
  ignoreFiles?: string[];
  maxFileSize?: number;
  customRules?: any[];
  /** Called for each file that was not scanned because it is over `maxFileSize` or could not be read. */
  onSkip?: (skipped: SkippedFile) => void;
}

export interface SkippedFile {
  file: string;
  reason: 'too-large' | 'unreadable';
}

export declare const SECRET_RULES: any[];

export declare function scanContent(
  content: string,
  filePath?: string,
  customRules?: any[]
): SecretFinding[];

export declare function scanPath(
  targetPath: string,
  options?: ScanOptions
): Promise<SecretFinding[]>;
