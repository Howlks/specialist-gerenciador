// A text is a ready sentence or a function that builds the sentence with the values.
// The parameters stay open (any) so each dictionary writes the functions without repeating the types.
export type Entry = string | ((...args: any[]) => string)
export type Dict = Record<string, Entry>
