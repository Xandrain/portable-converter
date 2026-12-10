declare module "piper-phonemize" {
  interface PhonemizeModule {
    callMain(args: string[]): void;
  }
  const createPiperPhonemize: (options: {
    print?: (text: string) => void;
    printErr?: (text: string) => void;
    locateFile?: (path: string) => string;
    wasmBinary?: ArrayBuffer;
    getPreloadedPackage?: (name: string, size: number) => ArrayBuffer;
  }) => Promise<PhonemizeModule>;
  export default createPiperPhonemize;
}
