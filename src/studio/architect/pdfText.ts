import { DINGBATS_RANGES, LIBERATION_RANGES, inRanges } from "./pdfCoverage.ts";

/**
 * What the PDF fonts can draw, and how text that holds anything else is made drawable.
 *
 * The drawings and the issue register are written in Liberation Sans, a TrueType font that ships with the app (public/pdfjs/standard_fonts, beside its licence file), with pdf-lib's standard
 * ZapfDingbats for the signs Liberation lacks: the tick, the cross, the star (pdfFonts.ts). Together they draw 841 characters: the Latin letters with their accents (the macron vowels of a Maori
 * place name included), Greek, Cyrillic, the usual signs and those dingbats. A name, an address, a room label or a typed note is free text, so every string that goes to a PDF passes through `printable`
 * first. A character neither font has prints as a question mark; text is composed first (NFC), so a letter typed as a base letter and a combining accent (what some keyboards and pasted text produce)
 * is the one character the font has, not a letter followed by a mark the font cannot place. Composing can also turn a character into two (about seventy letters of the Indic and Tibetan scripts, the
 * Devanagari letter U+0958 for one): those print two question marks, and a sign that composes to a letter the fonts have (the angstrom sign) prints that letter.
 *
 * Which characters those are comes from pdfCoverage.ts, a table made from the font files, so this stays a pure function of the text. If the Liberation file cannot be loaded the PDF is written in
 * the standard Helvetica font instead and `printableWinAnsi` decides: the Latin-1 letters and signs and the 27 extra signs of Windows code page 1252 (the euro, curly quotes, dashes and a few more),
 * the only characters Helvetica draws without throwing. Both are checked against the fonts themselves, character by character, in sheetExport.test.ts.
 */
export const inLiberation = (code: number) => inRanges(LIBERATION_RANGES, code);
export const inDingbats = (code: number) => inRanges(DINGBATS_RANGES, code);

export const printable = (text: string) => Array.from(text.normalize("NFC"), (character) => {
  const code = character.codePointAt(0)!;
  return inLiberation(code) || inDingbats(code) ? character : "?";
}).join("");

const WIN_ANSI_EXTRA = new Set([0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122]);
export const printableWinAnsi = (text: string) => Array.from(text.normalize("NFC"), (character) => {
  const code = character.codePointAt(0)!;
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code) ? character : "?";
}).join("");
