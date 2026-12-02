// Só o que os testes usam do Node (ler o GLB do disco), sem trazer o pacote @types/node inteiro para a janela.
declare module 'node:fs' {
  export function readFileSync(caminho: string): { buffer: ArrayBuffer; byteOffset: number; byteLength: number };
}
declare module 'node:url' {
  export function fileURLToPath(url: URL | string): string;
}
