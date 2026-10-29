/**
 * What the PDF's standard font can draw, and how text that holds anything else is made drawable.
 *
 * The drawings and the issue register are written with the standard Helvetica font, which draws the Latin-1 letters and signs and the 27 extra signs of Windows code page 1252 (the euro, curly quotes,
 * dashes and a few more) and refuses every other character: asking it to measure or draw one throws, and the whole PDF is lost. A name, an address, a room label or a typed note is free text, so
 * every string that goes to the font passes through `printable` first. A character the font has not got prints as a question mark; text is composed first (NFC), so a letter typed as a base letter
 * and a combining accent (what some keyboards and pasted text produce) is the one character the font has, not an "e" followed by a mark it cannot draw. Composing can also turn a character into two
 * (about seventy letters of the Indic and Tibetan scripts, the Devanagari letter U+0958 for one): those print two question marks, and a sign that composes to a letter the font has (the angstrom sign)
 * prints that letter.
 *
 * Checked against the font itself, character by character, in sheetExport.test.ts.
 */
const WIN_ANSI_EXTRA = new Set([0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122]);
export const printable = (text: string) => Array.from(text.normalize("NFC"), (character) => {
  const code = character.codePointAt(0)!;
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code) ? character : "?";
}).join("");

/** The same for a note that may hold line breaks: each line is made printable and the breaks are kept (the PDF library lays the lines out itself). */
export const printableLines = (text: string) => text.split(/\r\n|\r|\n/).map(printable).join("\n");
