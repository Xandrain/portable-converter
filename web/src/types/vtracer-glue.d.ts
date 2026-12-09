declare module "vtracer-glue" {
  export function instantiate(bytes: ArrayBuffer | Uint8Array): {
    vectorize_bytes(data: Uint8Array, options: object): string;
    vectorize_rgba(data: Uint8Array, width: number, height: number, options: object): string;
  };
}
