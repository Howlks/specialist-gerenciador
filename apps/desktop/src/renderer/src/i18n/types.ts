// Um texto é uma frase pronta ou uma função que monta a frase com os valores.
// Os parâmetros ficam abertos (any) para cada dicionário escrever as funções sem repetir os tipos.
export type Entry = string | ((...args: any[]) => string)
export type Dict = Record<string, Entry>
