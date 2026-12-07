/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import type { SourceElement } from "../parse/SourceElement.js";
import { TexMathFonts } from "./TexMathFonts.js";
import type { TexFontResolver } from "./TexMathFonts.js";
import { TexMathML } from "./TexMathML.js";
import type { TexMathMLResult } from "./TexMathML.js";
import type { TexDocument, TexGraphicBox, TexToken } from "./TexNodes.js";
import { TexParser } from "./TexParser.js";

export interface TexConversion {
    root: SourceElement;
    prefixes: ReadonlyMap<string, string>;
    problems: ReadonlyArray<string>;
}

export type TexGraphicHandler = (index: number, graphic: TexGraphicBox, content: TexMathMLResult) => string;

export type TexFontSource = (declared: ReadonlyArray<string>) => TexFontResolver;

const NO_FONTS: TexFontResolver = {
    family: (): string | undefined => undefined,
    has: (): boolean => true,
    scaleDowns: (): readonly [number, number] | undefined => undefined,
    standard: (): boolean => false
};

export class TexConverter {

    private readonly graphics: TexGraphicHandler;
    private readonly images: (source: string) => string;
    private readonly fonts: TexFontSource;

    constructor(graphics?: TexGraphicHandler, images?: (source: string) => string, fonts?: TexFontSource) {
        this.graphics = graphics ?? ((index: number): string => "#graphic-" + index);
        this.images = images ?? ((source: string): string => source);
        this.fonts = fonts ?? ((): TexFontResolver => NO_FONTS);
    }

    convert(source: string): TexConversion {
        const text: string = source.charCodeAt(0) === 0xFEFF ? source.substring(1) : source;
        let referenced: ReadonlySet<string> = new Set<string>();
        let parser: TexParser = new TexParser(new Map<string, ReadonlyArray<TexToken>>(), referenced);
        let document: TexDocument = parser.parse(text);
        // LaTeX's later runs read the labels and the mathtools references that the run before wrote to the aux file, until they settle
        // or latexmk's default of five runs is reached.
        for (let run: number = 1; run < 5 && this.rerun(parser, referenced); run++) {
            referenced = parser.referenced;
            parser = new TexParser(parser.labels, referenced);
            document = parser.parse(text);
        }
        // The fonts that the file sets are known once it is read, before its turned boxes are made, which take them too.
        const declared: Array<string> = [];
        for (const font of document.mathFonts) {
            for (const name of [font.name, font.script, font.scriptScript]) {
                if (!declared.includes(name)) {
                    declared.push(name);
                }
            }
        }
        const fonts: TexMathFonts = new TexMathFonts(document.mathFonts, this.fonts(declared), parser.symbols);
        const hrefs: Array<string> = [];
        const mathml: TexMathML = new TexMathML((index: number): string => hrefs[index] ?? "", this.images, fonts, document.mathFonts.length);
        for (let index: number = 0; index < document.graphics.length; index++) {
            // A box turned or scaled inside another comes before it in the list, so its href is known when the outer box is built.
            const graphic: TexGraphicBox = document.graphics[index];
            hrefs.push(this.graphics(index, graphic, mathml.content(graphic.content)));
        }
        const result: TexMathMLResult = mathml.document(document, text);
        return { root: result.root, prefixes: result.prefixes, problems: [...parser.problems] };
    }

    private rerun(parser: TexParser, referenced: ReadonlySet<string>): boolean {
        if (parser.referenced.size !== referenced.size || [...parser.referenced].some((key: string) => !referenced.has(key))) {
            return true;
        }
        if (parser.known.size === 0) {
            return parser.unresolved && parser.labels.size > 0;
        }
        for (const [key, value] of parser.labels) {
            const before: ReadonlyArray<TexToken> | undefined = parser.known.get(key);
            if (before === undefined || before.length !== value.length || before.some((token: TexToken, index: number) => token.text !== value[index].text)) {
                return true;
            }
        }
        return false;
    }
}
