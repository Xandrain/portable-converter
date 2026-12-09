export interface Pair {
  input: string;
  output: string;
  inputFamily: string;
  outputFamily: string;
  path: string;
  title: string;
}
interface FormatsJson {
  formats: { id: string; family: string }[];
}
interface RoutesJson {
  rules: { inputs: string[]; outputs: string[]; engines: { web: string | null } }[];
}
export declare function formatSlug(id: string): string;
export declare function formatLabel(id: string, lang?: string): string;
export declare function pairTitle(input: string, output: string, lang?: string): string;
export declare function pairPath(input: string, output: string): string;
export declare function webPairs(formats: FormatsJson, routes: RoutesJson): Pair[];
export declare function pairFromPath(pathname: string, formats: FormatsJson): { input: string; output: string } | null;
