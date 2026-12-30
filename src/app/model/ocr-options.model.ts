export type OcrProvider = 'pero' | 'tuzka';

export interface OcrDefaults {
  ocrProvider: OcrProvider;
  tuzkaOcrDomain?: string;
}

/** An omitted provider/model lets the server use its configured default. */
export interface OcrOptions {
  ocrProvider?: OcrProvider;
  peroOcrEngine?: string;
  tuzkaOcrEngine?: string;
  nightOnly?: boolean;
}

export interface TuzkaOcrDomain {
  id: string;
  label: string;
}
