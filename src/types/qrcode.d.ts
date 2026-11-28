// The small part of the qrcode package that lib/qr-art.ts uses.
declare module 'qrcode' {
  interface BitMatrix {
    size: number;
    get(row: number, col: number): number | boolean;
  }
  interface QRCodeModel {
    modules: BitMatrix;
    version: number;
  }
  const QRCode: {
    create(text: string, options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): QRCodeModel;
    toString(text: string, options?: Record<string, unknown>): Promise<string>;
    toFile(path: string, text: string, options?: Record<string, unknown>): Promise<void>;
  };
  export default QRCode;
}
