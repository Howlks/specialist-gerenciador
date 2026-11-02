// Um texto é uma frase pronta ou uma função que monta a frase com os valores.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Entry = string | ((...args: any[]) => string)
export type Dict = Record<string, Entry>
