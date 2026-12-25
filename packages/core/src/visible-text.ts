// A text someone else wrote, before it goes into an AI: what is on the screen has to be the text that goes.

/** A character that would move the cursor or turn the line around shows as its code, `<U+202E>`. Tabs and line breaks stay. */
export const visibleText = (text: string): string => text.replace(/(?![\t\n])[\p{Cc}\p{Bidi_Control}]/gu, (ch) => `<U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}>`)
