# Clean a text: coverage check

Made by `web/scripts/check-clean-text.mjs` on 2026-12-16. The lists of
`web/src/text/clean.ts` are written by hand; this compares them with Unicode's data and with
the lists of other open-source projects. Their code is not used by the site.

## Hidden, odd and control characters

| Source | Licence | Listed | Handled | Not handled |
| --- | --- | ---: | ---: | --- |
| [Unicode 17: Default_Ignorable_Code_Point](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 4174 | 4174 | none |
| [Unicode 17: General_Category=Format (Cf)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 170 | 170 | none |
| [Unicode 17: General_Category=Control (Cc)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 65 | 65 | none |
| [Unicode 17: General_Category=Space_Separator (Zs)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 17 | 17 | none |
| [Unicode 17: General_Category=Line_Separator (Zl)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 1 | 1 | none |
| [Unicode 17: General_Category=Paragraph_Separator (Zp)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 1 | 1 | none |
| [Unicode 17: General_Category=Private_Use (Co), plane 0](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 6400 | 6400 | none |
| [Unicode 17: White_Space](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 25 | 25 | none |
| [Unicode 17: Bidi_Control](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 12 | 12 | none |
| [Unicode 17: Join_Control](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 2 | 2 | none |
| [Unicode 17: Variation_Selector](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 260 | 260 | none |
| [Unicode 17: Noncharacter_Code_Point](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 66 | 66 | none |
| [Unicode 17: Prepended_Concatenation_Mark](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 13 | 13 | none |
| [Unicode 17: Dash (typography option)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 31 | 13 | U+058A, U+05BE, U+1400, U+1806, U+2053, U+207B, U+208B, U+2E17, U+2E1A, U+2E40, U+2E5D, U+301C, U+3030, U+30A0, U+FE31, U+FE32, U+10D6E, U+10EAD |
| [Unicode 17: Quotation_Mark (typography option)](https://www.unicode.org/reports/tr44/) | Unicode-3.0 | 30 | 13 | U+00AB, U+00BB, U+2039, U+203A, U+300C, U+300D, U+300E, U+300F, U+301D, U+301E, U+301F, U+FE41, U+FE42, U+FE43, U+FE44, U+FF62, U+FF63 |
| [char-out 3.0.0](https://github.com/spencermountain/char-out) | MIT | 4218 | 4217 | U+110B1 |
| [anti-trojan-source 1.13.1](https://github.com/lirantal/anti-trojan-source) | Apache-2.0 | 441 | 441 | none |
| [anti-trojan-source 1.13.1 --extended](https://github.com/lirantal/anti-trojan-source) | Apache-2.0 | 29 | 25 | U+0417, U+0442, U+0669, U+3130 |
| [ESLint 10.17.0 no-irregular-whitespace](https://eslint.org/docs/latest/rules/no-irregular-whitespace) | MIT | 24 | 24 | none |
| [zero-width 1.0.35](https://github.com/bluelovers/ws-string) | ISC | 368 | 368 | none |
| [VS Code InvisibleCharacters (main)](https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/base/common/strings.ts) | MIT | 465 | 463 | U+1CBB, U+1CBC |
| [invisible-characters.com (flopp, master)](https://raw.githubusercontent.com/flopp/invisible-characters/master/characters.json) | MIT | 74 | 65 | U+1D000, U+1D0F0, U+1D100, U+1D129, U+1D130, U+1D13F, U+1D140, U+1D145, U+1D150 |

Left alone on purpose:

- U+0417: Cyrillic Ze looks like the digit 3, not a letter: turning it into a digit would change real words.
- U+0442: Cyrillic te: not a look-alike of a Latin letter in Unicode's confusables.
- U+0669: Arabic-Indic digit nine: a digit, kept with the numbers it belongs to.
- U+1CBB: Unassigned, not an invisible one: a browser shows it as a box.
- U+1CBC: Unassigned, not an invisible one: a browser shows it as a box.
- U+3130: Unassigned, not an invisible one: a browser shows it as a box (the source calls it a filler, but U+3164 is the Hangul filler, which is handled).
- U+110B1: Kaithi vowel sign I: a visible vowel sign.
- U+1D000: The source gives this code to a Glagolitic letter by mistake: it is a visible Byzantine musical symbol.
- U+1D0F0: The source gives this code to a Glagolitic letter by mistake: it is a visible Byzantine musical symbol.
- U+1D100: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.
- U+1D129: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.
- U+1D130: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.
- U+1D13F: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.
- U+1D140: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.
- U+1D145: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.
- U+1D150: The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.

The typography option leaves on purpose the quotes and dashes it does not list: guillemets
(« » ‹ ›), the quotes of Chinese and Japanese (「 」 〝 〞), and dashes that belong to one
writing system (Armenian, Hebrew, Mongolian, Canadian syllabics, Japanese). They are part of
those languages, not a sign of anything.

## Look-alike letters

Source: [unhomoglyph 1.0.6 (Unicode confusables)](https://github.com/nodeca/unhomoglyph), MIT.

283 letters of other alphabets that Unicode's confusables map to a Latin letter; 283 in clean.ts. Latin variants (ɑ, ı, ſ) are not counted: they are letters of the Latin alphabet that real
languages use (Turkish ı), so they are left alone. Styled letters (𝐀, Ａ, ℍ) are counted under the
styled-letter rule instead.

Where clean.ts picks another letter (the confusables map to one "prototype"; clean.ts keeps the letter's case):

| Letter | Code | Confusables | clean.ts |
| --- | --- | --- | --- |
| ӏ | U+04CF | i | l |
