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

import { XMLAttribute } from "typesxml";
import type { XMLElement } from "typesxml";
import { MathMarkup } from "../mathml/MathMarkup.js";
import { MathOperators } from "../mathml/MathOperators.js";
import { SourceDOMBuilder } from "../parse/SourceDOMBuilder.js";
import { SourceElement } from "../parse/SourceElement.js";
import { TexMathFonts } from "./TexMathFonts.js";
import type { TexCharacterFont } from "./TexMathFonts.js";
import type { TexAccent, TexAtom, TexCell, TexCharacter, TexChars, TexClass, TexDelimiter, TexDocument, TexFenced, TexFormula, TexFraction, TexHList, TexHMath,
    TexList, TexMultiscripts, TexNode, TexNucleus, TexPadded, TexRow, TexRule, TexStack, TexTable } from "./TexNodes.js";
import { TexParser } from "./TexParser.js";

export interface TexMathMLResult {
    root: SourceElement;
    prefixes: ReadonlyMap<string, string>;
}

type Attributes = Array<readonly [string, string]>;

interface TexAtomStep {
    kind: "atom";
    first: TexAtom;
    last: TexAtom;
    style: number;
    text?: string;
}

interface TexSpaceStep {
    kind: "space";
    width: number;
    unit: string;
}

interface TexRuleStep {
    kind: "rule";
    rule: TexRule;
}

interface TexMiddleStep {
    kind: "middle";
    style: number;
    delimiter?: string;
}

interface TexOpenStep {
    kind: "open";
    attributes: Attributes;
}

interface TexCloseStep {
    kind: "close";
}

type TexStep = TexAtomStep | TexSpaceStep | TexRuleStep | TexMiddleStep | TexOpenStep | TexCloseStep;

const CLASSES: ReadonlyArray<TexClass> = ["ord", "op", "bin", "rel", "open", "close", "punct", "inner"];
const SPACING: string = "02340001" + "22*40001" + "33**3**3" + "44*04004" + "00*00000" + "02340001" + "11*11111" + "12341011";
const LETTER_VARIANTS: ReadonlyArray<readonly [string, string]> = [["normal", "bold"], ["", "bold-italic"], ["script", "bold-script"], ["normal", "bold"],
    ["italic", "bold-italic"], ["bold", "bold"], ["sans-serif", "bold-sans-serif"], ["monospace", "monospace"], ["double-struck", "double-struck"],
    ["fraktur", "bold-fraktur"], ["script", "bold-script"], ["bold-italic", "bold-italic"], ["bold-sans-serif", "bold-sans-serif"],
    ["sans-serif-italic", "sans-serif-bold-italic"], ["sans-serif-bold-italic", "sans-serif-bold-italic"], ["bold-fraktur", "bold-fraktur"]];
const DIGIT_VARIANTS: ReadonlyArray<readonly [string, string]> = [["", "bold"], ["", "bold"], ["", "bold"], ["", "bold"], ["", "bold"], ["bold", "bold"],
    ["sans-serif", "bold-sans-serif"], ["monospace", "monospace"], ["double-struck", "double-struck"], ["", "bold"], ["", "bold"], ["bold", "bold"],
    ["bold-sans-serif", "bold-sans-serif"], ["sans-serif", "bold-sans-serif"], ["bold-sans-serif", "bold-sans-serif"], ["bold", "bold"]];
const VARIATIONS: ReadonlyMap<number, string> = new Map<number, string>([[2, "\u{FE00}"], [10, "\u{FE01}"]]);
const SPACING_MARKS: ReadonlyMap<string, string> = new Map<string, string>([["\u{300}", "`"], ["\u{301}", "\u{B4}"], ["\u{302}", "^"],
    ["\u{303}", "~"], ["\u{304}", "\u{AF}"], ["\u{306}", "\u{2D8}"], ["\u{307}", "\u{2D9}"], ["\u{308}", "\u{A8}"], ["\u{30A}", "\u{2DA}"], ["\u{30B}", "\u{2DD}"],
    ["\u{30C}", "\u{2C7}"], ["\u{327}", "\u{B8}"], ["\u{328}", "\u{2DB}"], ["\u{331}", "\u{2CD}"], ["\u{332}", "_"], ["\u{20D6}", "\u{2190}"],
    ["\u{20D7}", "\u{2192}"], ["\u{20E1}", "\u{2194}"]]);
const DIGIT: RegExp = /^\p{Nd}$/u;
const NUMBER: RegExp = /^[\p{Nd}.]+$/u;
const TEXT_SIZE: number = 10;
const QUAD: string = "1em";

export class TexMathML {

    private readonly graphic: (index: number) => string;
    private readonly image: (source: string) => string;
    private readonly fonts: TexMathFonts;
    private readonly operators: MathOperators = new MathOperators();
    private version: string = "normal";
    private count: number = 0;
    private points: number = TEXT_SIZE;
    private builder: SourceDOMBuilder = new SourceDOMBuilder();
    private spacing: readonly [number, number, number] = [3 / 18, 4 / 18, 5 / 18];
    private nullDelimiter: number = 0.12;
    private lineWidth: number | undefined;
    private fleqn: boolean = false;
    private mathIndent: number = 0;
    private math: number = 0;

    constructor(graphic: (index: number) => string, image: (source: string) => string, fonts: TexMathFonts, count: number) {
        this.graphic = graphic;
        this.image = image;
        this.fonts = fonts;
        this.count = count;
    }

    private root(display: string): Attributes {
        const attributes: Attributes = [["xmlns", MathMarkup.NAMESPACE], ["display", display]];
        if (this.fonts.rootFamily !== undefined) {
            attributes.push(["style", "font-family: " + this.fonts.rootFamily]);
        }
        return attributes;
    }

    document(document: TexDocument, source: string): TexMathMLResult {
        // TEX.md 6.4: a file that holds one formula is that formula; text, or several formulas, make an inline formula of their sequence.
        this.lineWidth = document.lineWidth;
        this.fleqn = document.fleqn;
        this.mathIndent = document.mathIndent;
        const only: TexHMath | undefined = this.onlyFormula(document.items);
        this.begin();
        this.start("math", this.root(only !== undefined && only.formula.display ? "block" : "inline"));
        this.start("semantics", []);
        this.start("mrow", []);
        if (only !== undefined) {
            this.formula(only, false);
        } else {
            this.hlist(document.items);
        }
        this.end("mrow");
        this.start("annotation", [["encoding", "application/x-tex"]]);
        this.builder.characters(source);
        this.end("annotation");
        this.end("semantics");
        this.end("math");
        return this.finish();
    }

    content(items: TexHList): TexMathMLResult {
        // graphicx.dtx: the box that a transformation turns is an \hbox, one line at its natural width.
        const lineWidth: number | undefined = this.lineWidth;
        this.lineWidth = undefined;
        this.begin();
        this.start("math", this.root("inline"));
        this.start("mrow", []);
        this.hlist(items);
        this.end("mrow");
        this.end("math");
        this.lineWidth = lineWidth;
        return this.finish();
    }

    private begin(): void {
        this.builder = new SourceDOMBuilder();
        this.builder.initialize();
        this.builder.startDocument();
        this.math = 0;
        this.spacing = [3 / 18, 4 / 18, 5 / 18];
    }

    private finish(): TexMathMLResult {
        this.builder.endDocument();
        const root: XMLElement | undefined = this.builder.getDocument()?.getRoot();
        if (!(root instanceof SourceElement)) {
            throw new Error("The MathML tree of the formula has no root");
        }
        return { root, prefixes: this.builder.getPrefixes() };
    }

    private onlyFormula(items: TexHList): TexHMath | undefined {
        let found: TexHMath | undefined;
        for (const item of items) {
            if (item.kind === "par" || item.kind === "newline" || item.kind === "indent" || item.kind === "hspace") {
                continue;
            }
            if (item.kind !== "math" || found !== undefined) {
                return undefined;
            }
            found = item;
        }
        return found;
    }

    private start(name: string, attributes: ReadonlyArray<readonly [string, string]>): void {
        this.builder.startElement(name, attributes.map(([attribute, value]: readonly [string, string]) => new XMLAttribute(attribute, value)));
    }

    private end(name: string): void {
        this.builder.endElement(name);
    }

    private empty(name: string, attributes: ReadonlyArray<readonly [string, string]>): void {
        this.start(name, attributes);
        this.end(name);
    }

    private length(value: number, unit: string): string {
        const rounded: number = Math.round(value * 10000) / 10000;
        return rounded === 0 ? "0" : rounded + unit;
    }

    private sized(size: number, color: string | undefined): Attributes {
        // TeX sizes are in points and 1rem is the 10pt of the formula file; inside a formula a text keeps its own size, which
        // the script level would otherwise change.
        const attributes: Attributes = [];
        if (this.math > 0 || size !== TEXT_SIZE) {
            attributes.push(["mathsize", this.length(size / 10, "rem")]);
        }
        if (color !== undefined) {
            attributes.push(["mathcolor", color]);
        }
        return attributes;
    }

    private space(width: number, unit: string, attributes: Attributes = []): void {
        // TEX.md 7.8: a negative space is a negative margin, which MathML Core §3.3.1.2 adds to the advance of the row.
        if (width < 0) {
            this.empty("mspace", [...attributes, ["style", "margin-inline-end: " + this.length(width, unit)]]);
        } else if (width > 0) {
            this.empty("mspace", [...attributes, ["width", this.length(width, unit)]]);
        }
    }

    private hlist(items: TexHList): void {
        // A line ends at \\, \par and around a display; the break is written before what follows it, so that none ends the text.
        let started: boolean = false;
        let pending: boolean = false;
        const content: () => void = (): void => {
            if (pending) {
                this.empty("mspace", [["linebreak", "newline"]]);
                pending = false;
            }
            started = true;
        };
        for (const item of items) {
            switch (item.kind) {
                case "chars":
                    content();
                    this.chars(item);
                    break;
                case "hspace":
                    if (item.width !== 0) {
                        content();
                        this.space(item.width, item.unit, item.breakable ? this.sized(item.size, undefined)
                            : [...this.sized(item.size, undefined), ["linebreak", "nobreak"]]);
                    }
                    break;
                case "indent":
                    if (item.width !== 0) {
                        content();
                        this.space(item.width, "rem");
                    }
                    break;
                case "math":
                    if (item.formula.display) {
                        pending = started;
                        content();
                        this.formula(item, true);
                        pending = true;
                    } else {
                        content();
                        this.formula(item, true);
                    }
                    break;
                case "newline":
                case "par":
                    pending = started;
                    break;
                default: {
                    content();
                    const attributes: Attributes = item.color === undefined ? [] : [["mathcolor", item.color]];
                    if (attributes.length > 0) {
                        this.start("mrow", attributes);
                    }
                    this.nucleus(item.nucleus, 1, "ord");
                    if (attributes.length > 0) {
                        this.end("mrow");
                    }
                    break;
                }
            }
        }
    }

    private chars(item: TexChars): void {
        const attributes: Attributes = [];
        if (item.variant !== undefined) {
            attributes.push(["mathvariant", item.variant]);
        }
        attributes.push(...this.sized(item.size, item.color));
        if (item.caps) {
            attributes.push(["style", "font-variant-caps: small-caps"]);
        }
        this.start("mtext", attributes);
        this.builder.characters(item.text);
        this.end("mtext");
    }

    private text(items: TexHList): void {
        if (items.length === 1 && items[0].kind === "chars") {
            this.chars(items[0]);
            return;
        }
        this.start("mrow", []);
        this.hlist(items);
        this.end("mrow");
    }

    private formula(item: TexHMath, wrap: boolean): void {
        // tex.web §1194: the math spacing, the null delimiter space and the fonts of a formula are those in force where it ends.
        const formula: TexFormula = item.formula;
        const spacing: readonly [number, number, number] = this.spacing;
        const nullDelimiter: number = this.nullDelimiter;
        const version: string = this.version;
        const count: number = this.count;
        const points: number = this.points;
        this.spacing = [formula.spacing[0] / 18, formula.spacing[1] / 18, formula.spacing[2] / 18];
        this.nullDelimiter = formula.nulldelimiter;
        this.version = formula.version;
        this.count = formula.fonts;
        this.points = item.size;
        const attributes: Attributes = this.sized(item.size, item.color);
        this.math++;
        if (formula.display) {
            this.display(formula, attributes);
        } else if (attributes.length === 0) {
            this.list(formula.list, 1, wrap);
        } else {
            this.start("mrow", attributes);
            this.list(formula.list, 1, false);
            this.end("mrow");
        }
        this.math--;
        this.spacing = spacing;
        this.nullDelimiter = nullDelimiter;
        this.version = version;
        this.count = count;
        this.points = points;
    }

    private display(formula: TexFormula, attributes: Attributes): void {
        // TEX.md 6.5: without a line width a display is the box of the formula and its number follows a quad away (tex.web
        // §1202, math_quad); with one, the display is centered in the line, or indented by \mathindent, and the number is flush.
        const display: Attributes = [...attributes, ["displaystyle", "true"], ["scriptlevel", "0"]];
        const only: TexNode | undefined = formula.list.length === 1 ? formula.list[0] : undefined;
        if (only !== undefined && only.kind === "atom" && only.nucleus.kind === "table" && only.nucleus.display && only.superscript === undefined
            && only.subscript === undefined) {
            this.start("mrow", display);
            this.table(only.nucleus, formula.leqno);
            this.end("mrow");
            return;
        }
        const tag: TexHList | undefined = formula.tag;
        const lineWidth: number | undefined = this.lineWidth;
        if (lineWidth === undefined) {
            this.start("mrow", display);
            if (tag !== undefined && formula.leqno) {
                this.text(tag);
                this.space(1, "em");
            }
            this.list(formula.list, 0, true);
            if (tag !== undefined && !formula.leqno) {
                this.space(1, "em");
                this.text(tag);
            }
            this.end("mrow");
            return;
        }
        this.start("mtable", [...display, ["style", "width: " + this.length(lineWidth, "rem")]]);
        this.start("mtr", []);
        const side: boolean = tag !== undefined && !this.fleqn;
        if (tag !== undefined && formula.leqno) {
            this.tagCell(tag, false, true, 0);
        } else if (side) {
            this.tagCell(tag, true, true, 0);
        }
        const styles: Array<string> = ["padding: 0", "text-align: " + (this.fleqn ? "left" : "center")];
        if (this.fleqn && this.mathIndent > 0) {
            styles.push("padding-inline-start: " + this.length(this.mathIndent, "rem"));
        }
        this.start("mtd", [["style", styles.join("; ")]]);
        this.list(formula.list, 0, false);
        this.end("mtd");
        if (tag !== undefined && !formula.leqno) {
            this.tagCell(tag, false, false, 0);
        } else if (side) {
            this.tagCell(tag, true, false, 0);
        }
        this.end("mtr");
        this.end("mtable");
    }

    private tagCell(tag: TexHList | undefined, phantom: boolean, left: boolean, below: number): void {
        // The number is at least a quad from the formula; a hidden copy on the other side keeps the formula centered in the line.
        const styles: Array<string> = ["padding: 0", "text-align: " + (left ? "left" : "right"), (left ? "padding-inline-end: " : "padding-inline-start: ") + QUAD];
        if (below > 0) {
            styles.push("padding-block-end: " + this.length(below, "rem"));
        }
        this.start("mtd", [["style", styles.join("; ")]]);
        if (tag !== undefined) {
            if (phantom) {
                this.start("mphantom", []);
            }
            this.text(tag);
            if (phantom) {
                this.end("mphantom");
            }
        }
        this.end("mtd");
    }

    private expand(list: TexList, style: number): Array<TexNode> {
        // tex.web §731: \mathchoice takes the list of the style in force where it stands.
        const nodes: Array<TexNode> = [];
        let current: number = style;
        const visit: (items: TexList) => void = (items: TexList): void => {
            for (const node of items) {
                if (node.kind === "choice") {
                    visit(node.lists[Math.max(0, Math.min(3, current))]);
                    continue;
                }
                if (node.kind === "style") {
                    current = node.style;
                }
                nodes.push(node);
            }
        };
        visit(list);
        return nodes;
    }

    private classes(nodes: ReadonlyArray<TexNode>): Array<TexClass | undefined> {
        // TeXbook Appendix G, rules 5 and 6, and tex.web §729: a bin atom where no binary operation can be is ord.
        const classes: Array<TexClass | undefined> = nodes.map((node: TexNode) => node.kind === "atom" ? node.texClass : undefined);
        let last: number = -1;
        let lastClass: TexClass = "op";
        for (let index: number = 0; index < nodes.length; index++) {
            const node: TexNode = nodes[index];
            if (node.kind === "middle") {
                if (lastClass === "bin" && last >= 0) {
                    classes[last] = "ord";
                }
                last = -1;
                lastClass = "open";
                continue;
            }
            if (node.kind !== "atom") {
                continue;
            }
            let texClass: TexClass = node.texClass;
            if (texClass === "bin" && (lastClass === "bin" || lastClass === "op" || lastClass === "rel" || lastClass === "open" || lastClass === "punct")) {
                texClass = "ord";
            }
            if ((texClass === "rel" || texClass === "close" || texClass === "punct") && lastClass === "bin" && last >= 0) {
                classes[last] = "ord";
            }
            classes[index] = texClass;
            last = index;
            lastClass = texClass;
        }
        if (lastClass === "bin" && last >= 0) {
            classes[last] = "ord";
        }
        return classes;
    }

    private run(nodes: ReadonlyArray<TexNode>, classes: ReadonlyArray<TexClass | undefined>, index: number, style: number): readonly [string | undefined, number] {
        // TEX.md 7.2 and 7.3: a run of upright letters of one alphabet and one font is one mi, and digits with at most one point
        // between them one mn; only the last atom of a run may have scripts.
        const first: TexNode = nodes[index];
        if (first.kind !== "atom" || first.texClass !== "ord" || first.nucleus.kind !== "char" || classes[index] !== "ord") {
            return [undefined, index];
        }
        const character: TexCharacter = first.nucleus;
        const letters: boolean = character.letter && character.family !== 1;
        const digits: boolean = DIGIT.test(character.text);
        if (!letters && !digits) {
            return [undefined, index];
        }
        let text: string = character.text;
        let end: number = index;
        let point: boolean = false;
        for (;;) {
            const current: TexNode = nodes[end];
            if (current.kind !== "atom" || current.superscript !== undefined || current.subscript !== undefined) {
                break;
            }
            const next: TexCharacter | undefined = this.runCharacter(nodes, classes, end + 1, first, style);
            if (next === undefined) {
                break;
            }
            if (letters && next.letter) {
                text += next.text;
                end++;
                continue;
            }
            if (digits && DIGIT.test(next.text)) {
                text += next.text;
                end++;
                continue;
            }
            if (digits && next.text === "." && !point) {
                const after: TexCharacter | undefined = this.runCharacter(nodes, classes, end + 2, first, style);
                const pointAtom: TexNode = nodes[end + 1];
                if (after !== undefined && DIGIT.test(after.text) && pointAtom.kind === "atom" && pointAtom.superscript === undefined
                    && pointAtom.subscript === undefined) {
                    text += next.text;
                    point = true;
                    end++;
                    continue;
                }
            }
            break;
        }
        return end === index ? [undefined, index] : [text, end];
    }

    private runCharacter(nodes: ReadonlyArray<TexNode>, classes: ReadonlyArray<TexClass | undefined>, index: number, first: TexAtom, style: number)
        : TexCharacter | undefined {
        const node: TexNode | undefined = nodes[index];
        if (node === undefined || node.kind !== "atom" || node.texClass !== "ord" || classes[index] !== "ord" || node.nucleus.kind !== "char"
            || first.nucleus.kind !== "char") {
            return undefined;
        }
        const character: TexCharacter = node.nucleus;
        const base: TexCharacter = first.nucleus;
        if (character.family !== base.family || character.bold !== base.bold || node.version !== first.version) {
            return undefined;
        }
        if (!this.fonts.declared()) {
            return character;
        }
        const version: string = first.version ?? this.version;
        const left: TexCharacterFont = this.characterFont(base.text, base, version, style);
        const right: TexCharacterFont = this.characterFont(character.text, character, version, style);
        return left.family === right.family && left.bold === right.bold && (left.changed ? left.style : "") === (right.changed ? right.style : "")
            ? character : undefined;
    }

    private characterFont(text: string, character: TexCharacter, version: string, style: number): TexCharacterFont {
        return this.fonts.character(text.codePointAt(0) ?? 0, character.family, character.styled, character.bold, version, this.count, this.points, style);
    }

    private symbolFont(text: string, style: number): Attributes {
        // A delimiter or a mark is drawn with the font that its character takes.
        const font: TexCharacterFont = this.fonts.character(text.codePointAt(0) ?? 0, 0, false, false, this.version, this.count, this.points, style);
        return font.family === undefined ? [] : [["style", "font-family: " + font.family]];
    }

    private glue(steps: Array<TexStep>, left: TexClass, right: TexClass, style: number): void {
        // tex.web §764: 1 is a thin space only in display and text style, 2 a thin space, 3 a medium and 4 a thick space only in
        // display and text style.
        const code: string = SPACING.charAt(CLASSES.indexOf(left) * 8 + CLASSES.indexOf(right));
        const loose: boolean = style < 2;
        let width: number = 0;
        if (code === "2" || (code === "1" && loose)) {
            width = this.spacing[0];
        } else if (code === "3" && loose) {
            width = this.spacing[1];
        } else if (code === "4" && loose) {
            width = this.spacing[2];
        }
        if (width !== 0) {
            steps.push({ kind: "space", width, unit: "em" });
        }
    }

    private plan(list: TexList, style: number): Array<TexStep> {
        // tex.web §719 to §767: the classes are fixed first, then the space between two atoms comes before the second, in the
        // style in force there; explicit spaces, rules and style changes are not atoms.
        const nodes: Array<TexNode> = this.expand(list, style);
        const classes: Array<TexClass | undefined> = this.classes(nodes);
        const steps: Array<TexStep> = [];
        let current: number = style;
        let previous: TexClass | undefined;
        let wrappers: number = 0;
        for (let index: number = 0; index < nodes.length; index++) {
            const node: TexNode = nodes[index];
            switch (node.kind) {
                case "style":
                    current = node.style;
                    steps.push({ kind: "open", attributes: [["displaystyle", current === 0 ? "true" : "false"], ["scriptlevel", String(Math.max(0, current - 1))]] });
                    wrappers++;
                    break;
                case "color":
                    if (node.color !== undefined) {
                        steps.push({ kind: "open", attributes: [["mathcolor", node.color]] });
                        wrappers++;
                    }
                    break;
                case "nonscript": {
                    // tex.web §732: \nonscript cancels the glue after it in script and scriptscript styles.
                    const next: TexNode | undefined = nodes[index + 1];
                    if (current >= 2 && next !== undefined && next.kind === "space") {
                        index++;
                    }
                    break;
                }
                case "space":
                    if (node.width !== 0) {
                        steps.push({ kind: "space", width: node.width, unit: node.unit });
                    }
                    break;
                case "rule":
                    steps.push({ kind: "rule", rule: node });
                    break;
                case "middle": {
                    // e-TeX: \middle closes the part before it and opens the part after it.
                    if (previous !== undefined) {
                        this.glue(steps, previous, "close", current);
                    }
                    const step: TexMiddleStep = { kind: "middle", style: current };
                    if (node.delimiter !== undefined) {
                        step.delimiter = node.delimiter;
                    }
                    steps.push(step);
                    previous = "open";
                    break;
                }
                case "atom": {
                    const texClass: TexClass = classes[index] ?? node.texClass;
                    if (previous !== undefined) {
                        this.glue(steps, previous, texClass, current);
                    }
                    const [text, end]: readonly [string | undefined, number] = this.run(nodes, classes, index, current);
                    const step: TexAtomStep = { kind: "atom", first: node, last: nodes[end] as TexAtom, style: current };
                    if (text !== undefined) {
                        step.text = text;
                    }
                    steps.push(step);
                    previous = texClass;
                    index = end;
                    break;
                }
                default:
                    break;
            }
        }
        for (let index: number = 0; index < wrappers; index++) {
            steps.push({ kind: "close" });
        }
        return steps;
    }

    private list(list: TexList, style: number, wrap: boolean): void {
        // A list of one element is that element; the others are an mrow when the place needs one element.
        const steps: Array<TexStep> = this.plan(list, style);
        const single: boolean = steps.length === 1 && steps[0].kind !== "open";
        const row: boolean = wrap && !single;
        if (row) {
            this.start("mrow", []);
        }
        for (const step of steps) {
            this.step(step);
        }
        if (row) {
            this.end("mrow");
        }
    }

    private step(step: TexStep): void {
        switch (step.kind) {
            case "atom":
                this.atom(step);
                return;
            case "space":
                this.space(step.width, step.unit);
                return;
            case "rule":
                this.rule(step.rule);
                return;
            case "middle":
                if (step.delimiter === undefined) {
                    this.space(this.nullDelimiter, "rem");
                } else {
                    this.operator(step.delimiter, [["stretchy", "true"], ["symmetric", "true"], ["fence", "true"], ...this.symbolFont(step.delimiter, step.style)]);
                }
                return;
            case "open":
                this.start("mstyle", step.attributes);
                return;
            default:
                this.end("mstyle");
                return;
        }
    }

    private rule(rule: TexRule): void {
        const attributes: Attributes = [];
        if (rule.width !== 0) {
            attributes.push(["width", this.length(rule.width, "rem")]);
        }
        if (rule.height !== 0) {
            attributes.push(["height", this.length(rule.height, "rem")]);
        }
        if (rule.depth !== 0) {
            attributes.push(["depth", this.length(rule.depth, "rem")]);
        }
        if (rule.visible) {
            attributes.push(["mathbackground", "currentcolor"]);
        }
        this.empty("mspace", attributes);
    }

    private atom(step: TexAtomStep): void {
        // amsbsy.dtx: the argument of \boldsymbol is a formula of its own, in the bold math version.
        const version: string = this.version;
        this.version = step.last.version ?? version;
        this.scripted(step);
        this.version = version;
    }

    private scripted(step: TexAtomStep): void {
        // TEX.md 7.4: an op atom puts its limits above and below in display style unless \nolimits, and always with \limits.
        const atom: TexAtom = step.last;
        const style: number = step.style;
        const subscript: TexList | undefined = atom.subscript;
        const superscript: TexList | undefined = atom.superscript;
        if (subscript === undefined && superscript === undefined) {
            this.base(step);
            return;
        }
        const limits: boolean = atom.texClass === "op" && (atom.limits === TexParser.LIMITS || ((atom.limits ?? 0) === 0 && style === 0));
        let element: string;
        if (subscript !== undefined && superscript !== undefined) {
            element = limits ? "munderover" : "msubsup";
        } else if (subscript !== undefined) {
            element = limits ? "munder" : "msub";
        } else {
            element = limits ? "mover" : "msup";
        }
        this.start(element, []);
        this.base(step);
        const script: number = style <= 1 ? 2 : 3;
        if (subscript !== undefined) {
            this.list(subscript, script, true);
        }
        if (superscript !== undefined) {
            this.list(superscript, script, true);
        }
        this.end(element);
    }

    private base(step: TexAtomStep): void {
        if (step.text !== undefined && step.first.nucleus.kind === "char") {
            this.token(step.text, step.first.nucleus, "ord", step.style);
            return;
        }
        this.nucleus(step.first.nucleus, step.style, step.first.texClass);
    }

    private isOperator(text: string): boolean {
        const operators: MathOperators = this.operators;
        return operators.category(text, "infix") !== MathOperators.DEFAULT || operators.category(text, "prefix") !== MathOperators.DEFAULT
            || operators.category(text, "postfix") !== MathOperators.DEFAULT;
    }

    private token(text: string, character: TexCharacter, texClass: TexClass, style: number): void {
        // TEX.md 7.2: letters are mi, digits mn, symbols of the operator classes mo, and an ord symbol mo only when MathML Core's
        // dictionary has it; 7.3: the alphabets apply to letters and digits, and bold to operators by its weight.
        const family: number = character.family >= 0 && character.family < 16 ? character.family : 0;
        const font: TexCharacterFont = this.characterFont(text, character, this.version, style);
        const variants: number = font.bold ? 1 : 0;
        const css: Attributes = font.family === undefined ? [] : [["style", "font-family: " + font.family]];
        if (NUMBER.test(text) && DIGIT.test(text.charAt(0))) {
            const variant: string = this.variant(DIGIT_VARIANTS[family][variants], font, "normal");
            if (font.standard) {
                this.start("mn", this.standardFace(variant, font));
            } else {
                this.start("mn", variant === "" ? css : [["mathvariant", variant], ...css]);
            }
            this.builder.characters(text);
            this.end("mn");
            return;
        }
        if (character.letter) {
            const implicit: string = [...text].length === 1 ? "italic" : "normal";
            const variant: string = this.variant(LETTER_VARIANTS[family][variants], font, implicit);
            if (font.standard) {
                this.start("mi", [["mathvariant", "normal"], ...this.standardFace(variant === "" ? implicit : variant, font)]);
                this.builder.characters(text);
                this.end("mi");
                return;
            }
            const selector: string | undefined = font.changed ? TexMathFonts.selector(font.style) : VARIATIONS.get(family);
            const letters: string = this.fonts.substitute(font.style, text);
            this.start("mi", variant === "" ? css : [["mathvariant", variant], ...css]);
            this.builder.characters(selector === undefined ? letters : [...letters].map((letter: string) => letter + selector).join(""));
            this.end("mi");
            return;
        }
        const styles: Array<string> = font.bold ? ["font-weight: bold"] : [];
        if (font.family !== undefined) {
            styles.push("font-family: " + font.family);
        }
        const attributes: Attributes = styles.length === 0 ? [] : [["style", styles.join("; ")]];
        if (texClass === "ord" && !this.isOperator(text)) {
            this.start("mi", font.standard ? [["mathvariant", "normal"], ...attributes] : attributes);
            this.builder.characters(text);
            this.end("mi");
            return;
        }
        this.operator(text, attributes);
    }

    private standardFace(variant: string, font: TexCharacterFont): Attributes {
        // CSSMedia's last font for TeX is the standard Times of PDF, which has no mathematical alphanumeric symbols: a letter is
        // the plain one in the standard face of its style, and the styles that no standard face has are upright.
        const styles: Array<string> = [];
        if (variant.includes("bold")) {
            styles.push("font-weight: bold");
        }
        if (variant.includes("italic")) {
            styles.push("font-style: italic");
        }
        if (variant.includes("sans-serif")) {
            styles.push("font-family: sans-serif");
        } else if (variant === "monospace") {
            styles.push("font-family: monospace");
        } else if (font.family !== undefined) {
            styles.push("font-family: " + font.family);
        }
        return styles.length === 0 ? [] : [["style", styles.join("; ")]];
    }

    private variant(legacy: string, font: TexCharacterFont, implicit: string): string {
        // A letter that the math fonts move to another style shows that style, unless the element shows it already.
        if (!font.changed) {
            return legacy;
        }
        const wanted: string = TexMathFonts.variant(font.style, font.bold);
        return wanted === (legacy === "" ? implicit : legacy) ? legacy : wanted;
    }

    private operator(text: string, attributes: Attributes): void {
        // TEX.md 7.2: TeX puts all the space between atoms and decides limits by its style, so MathML adds no space and moves nothing.
        const values: Map<string, string> = new Map<string, string>([["lspace", "0"], ["rspace", "0"], ["stretchy", "false"], ["movablelimits", "false"]]);
        for (const [name, value] of attributes) {
            values.set(name, value);
        }
        this.start("mo", [...values.entries()]);
        this.builder.characters(text);
        this.end("mo");
    }

    private nucleus(nucleus: TexNucleus, style: number, texClass: TexClass): void {
        switch (nucleus.kind) {
            case "char":
                this.token(nucleus.text, nucleus, texClass, style);
                return;
            case "list":
                this.list(nucleus.list, style, true);
                return;
            case "fraction":
                this.fraction(nucleus, style);
                return;
            case "radical":
                if (nucleus.index === undefined) {
                    this.start("msqrt", []);
                    this.list(nucleus.body, style, false);
                    this.end("msqrt");
                } else {
                    this.start("mroot", []);
                    this.list(nucleus.body, style, true);
                    this.list(nucleus.index, 3, true);
                    this.end("mroot");
                }
                return;
            case "accent":
                this.accent(nucleus, style, texClass === "op");
                return;
            case "stack":
                this.stack(nucleus, style);
                return;
            case "fenced":
                this.fenced(nucleus, style);
                return;
            case "delimiter":
                this.delimiter(nucleus, style);
                return;
            case "table":
                this.table(nucleus, false);
                return;
            case "text":
                this.text(nucleus.items);
                return;
            case "enclose":
                this.start("menclose", [["notation", nucleus.notation]]);
                this.list(nucleus.body, style, false);
                this.end("menclose");
                return;
            case "padded":
                this.padded(nucleus, style);
                return;
            case "graphic":
                this.empty("mglyph", [["src", this.graphic(nucleus.index)]]);
                return;
            case "image": {
                const attributes: Attributes = [["src", this.image(nucleus.source)]];
                if (nucleus.width !== undefined) {
                    attributes.push(["width", this.length(nucleus.width, "rem")]);
                }
                if (nucleus.height !== undefined) {
                    attributes.push(["height", this.length(nucleus.height, "rem")]);
                }
                this.empty("mglyph", attributes);
                return;
            }
            case "error":
                // TEX.md 9: an undefined command or environment shows its name in an merror, MathML 4's element for error messages.
                this.start("merror", []);
                this.start("mtext", []);
                this.builder.characters(nucleus.text);
                this.end("mtext");
                this.end("merror");
                return;
            case "multiscripts":
                this.multiscripts(nucleus, style);
                return;
            default:
                this.start("mrow", [["style", nucleus.style]]);
                if (nucleus.body !== undefined) {
                    this.list(nucleus.body, style, false);
                }
                if (nucleus.text !== undefined) {
                    this.hlist(nucleus.text);
                }
                this.end("mrow");
                return;
        }
    }

    private fraction(fraction: TexFraction, style: number): void {
        // TeXbook Appendix G, rule 15: numerator and denominator one style smaller; tex.web §748: without delimiters the fraction
        // has \nulldelimiterspace on each side, which replaces the padding of MathML Core's mfrac.
        const inner: number = style === 0 ? 1 : (style === 1 ? 2 : 3);
        const delimited: boolean = fraction.left !== undefined || fraction.right !== undefined;
        const attributes: Attributes = [];
        if (fraction.thickness !== undefined) {
            attributes.push(["linethickness", this.length(fraction.thickness, "rem")]);
        }
        const numerator: string | undefined = this.fillAlignment(fraction.numerator);
        const denominator: string | undefined = this.fillAlignment(fraction.denominator);
        if (numerator !== undefined) {
            attributes.push(["numalign", numerator]);
        }
        if (denominator !== undefined) {
            attributes.push(["denomalign", denominator]);
        }
        attributes.push(["style", "padding-inline: " + (delimited ? "0" : this.length(this.nullDelimiter, "rem"))]);
        if (delimited) {
            this.start("mrow", []);
            this.fractionDelimiter(fraction.left, style);
        }
        this.start("mfrac", attributes);
        this.list(fraction.numerator, inner, true);
        this.list(fraction.denominator, inner, true);
        this.end("mfrac");
        if (delimited) {
            this.fractionDelimiter(fraction.right, style);
            this.end("mrow");
        }
    }

    private fillAlignment(list: TexList): string | undefined {
        // tex.web §715: the narrower part of a fraction is reboxed between \hss glue, which fill glue at one edge overpowers.
        let leading: boolean = false;
        let trailing: boolean = false;
        let content: boolean = false;
        for (const node of list) {
            if (node.kind === "space" && node.fill) {
                if (content) {
                    trailing = true;
                } else {
                    leading = true;
                }
            } else if (node.kind === "atom" || node.kind === "middle" || (node.kind === "space" && node.width !== 0) || (node.kind === "rule" && node.width !== 0)) {
                content = true;
                trailing = false;
            }
        }
        if (leading === trailing) {
            return undefined;
        }
        return leading ? "right" : "left";
    }

    private fractionDelimiter(delimiter: string | undefined, style: number): void {
        if (delimiter === undefined) {
            this.space(this.nullDelimiter, "rem");
        } else {
            this.operator(delimiter, [["stretchy", "true"], ["symmetric", "true"], ...this.symbolFont(delimiter, style)]);
        }
    }

    private accent(accent: TexAccent, style: number, operator: boolean): void {
        // TEX.md 7.7: the mark is the spacing form of the combining character, as a lone combining mark has nothing to combine
        // with; an over or under construction is an operator whose mark is no accent.
        const element: string = accent.under ? "munder" : "mover";
        this.start(element, [[accent.under ? "accentunder" : "accent", operator ? "false" : "true"]]);
        this.list(accent.body, style, true);
        const mark: string = SPACING_MARKS.get(accent.mark) ?? accent.mark;
        this.operator(mark, [["stretchy", accent.stretchy ? "true" : "false"], ...this.symbolFont(accent.mark, style)]);
        this.end(element);
    }

    private stack(stack: TexStack, style: number): void {
        const script: number = style <= 1 ? 2 : 3;
        let element: string | undefined;
        if (stack.over !== undefined && stack.under !== undefined) {
            element = "munderover";
        } else if (stack.over !== undefined) {
            element = "mover";
        } else if (stack.under !== undefined) {
            element = "munder";
        }
        if (element === undefined) {
            this.list(stack.base, style, true);
            return;
        }
        this.start(element, []);
        this.list(stack.base, style, true);
        if (stack.under !== undefined) {
            this.list(stack.under, script, true);
        }
        if (stack.over !== undefined) {
            this.list(stack.over, script, true);
        }
        this.end(element);
    }

    private fenced(fenced: TexFenced, style: number): void {
        // TEX.md 7.6: the delimiters of \left and \right stretch to the list between them; "." is the null delimiter space.
        this.start("mrow", []);
        if (fenced.left === undefined) {
            this.space(this.nullDelimiter, "rem");
        } else {
            this.operator(fenced.left, [["stretchy", "true"], ["symmetric", "true"], ["fence", "true"], ["form", "prefix"], ...this.symbolFont(fenced.left, style)]);
        }
        this.list(fenced.body, style, false);
        if (fenced.right === undefined) {
            this.space(this.nullDelimiter, "rem");
        } else {
            this.operator(fenced.right, [["stretchy", "true"], ["symmetric", "true"], ["fence", "true"], ["form", "postfix"],
                ...this.symbolFont(fenced.right, style)]);
        }
        this.end("mrow");
    }

    private delimiter(delimiter: TexDelimiter, style: number): void {
        // A sized delimiter has the size its command computed; a horizontal one stretches to its scripts, and at least to its size.
        if (delimiter.text === undefined) {
            this.space(this.nullDelimiter, "rem");
            return;
        }
        const font: Attributes = this.symbolFont(delimiter.text, style);
        if (!delimiter.inline) {
            const size: string = this.length(delimiter.size, "em");
            this.operator(delimiter.text, [["stretchy", "true"], ["symmetric", "true"], ["minsize", size], ["maxsize", size], ...font]);
            return;
        }
        if (delimiter.size <= 0) {
            this.operator(delimiter.text, [["stretchy", "true"], ...font]);
            return;
        }
        this.start("mover", [["accent", "true"]]);
        this.operator(delimiter.text, [["stretchy", "true"], ...font]);
        this.empty("mspace", [["width", this.length(delimiter.size, "em")]]);
        this.end("mover");
    }

    private padded(padded: TexPadded, style: number): void {
        // TEX.md 7.8: a box of a given size, its content raised, hidden or moved by a part of its own width, as \llap and \clap do.
        const attributes: Attributes = [];
        if (padded.width !== undefined) {
            attributes.push(["width", this.length(padded.width, "rem")]);
        }
        if (padded.height !== undefined) {
            attributes.push(["height", this.length(padded.height, "rem")]);
        }
        if (padded.depth !== undefined) {
            attributes.push(["depth", this.length(padded.depth, "rem")]);
        }
        if (padded.voffset !== undefined && padded.voffset !== 0) {
            attributes.push(["voffset", this.length(padded.voffset, "rem")]);
        }
        const element: string = attributes.length > 0 ? "mpadded" : "mrow";
        const shifted: boolean = padded.shift !== undefined && padded.shift !== 0;
        this.start(element, attributes);
        if (padded.phantom) {
            this.start("mphantom", []);
        }
        if (shifted) {
            this.start("mrow", [["style", "transform: translateX(" + padded.shift + "%)"]]);
        }
        if (padded.body !== undefined) {
            this.list(padded.body, style, false);
        }
        if (padded.text !== undefined) {
            this.hlist(padded.text);
        }
        if (shifted) {
            this.end("mrow");
        }
        if (padded.phantom) {
            this.end("mphantom");
        }
        this.end(element);
    }

    private multiscripts(scripts: TexMultiscripts, style: number): void {
        const script: number = style <= 1 ? 2 : 3;
        const field: (list: TexList | undefined) => void = (list: TexList | undefined): void => {
            if (list === undefined) {
                this.empty("mrow", []);
            } else {
                this.list(list, script, true);
            }
        };
        this.start("mmultiscripts", []);
        this.list(scripts.base, style, true);
        for (const [subscript, superscript] of scripts.post) {
            field(subscript);
            field(superscript);
        }
        if (scripts.pre.length > 0) {
            this.empty("mprescripts", []);
            for (const [subscript, superscript] of scripts.pre) {
                field(subscript);
                field(superscript);
            }
        }
        this.end("mmultiscripts");
    }

    private table(table: TexTable, leqno: boolean): void {
        // TEX.md 7.9: every alignment is an mtable whose cells carry the column alignment, the spacing, the rules and the struts;
        // the numbers of a display take a column of their own.
        const tagged: boolean = table.display && table.rows.some((row: TexRow) => row.tag !== undefined);
        const lineWidth: number | undefined = table.display ? this.lineWidth : table.width;
        const side: boolean = table.display && tagged && this.lineWidth !== undefined && !this.fleqn;
        const attributes: Attributes = [];
        if (table.vertical === "top" || table.vertical === "baseline") {
            attributes.push(["align", "baseline 1"]);
        } else if (table.vertical === "bottom") {
            attributes.push(["align", "baseline -1"]);
        }
        if (lineWidth !== undefined) {
            attributes.push(["style", "width: " + this.length(lineWidth, "rem")]);
        }
        this.start("mtable", attributes);
        const total: number = table.columns + (tagged ? 1 : 0) + (side ? 1 : 0);
        let lastRow: number = -1;
        for (let index: number = 0; index < table.rows.length; index++) {
            if (table.rows[index].intertext === undefined) {
                lastRow = index;
            }
        }
        for (let index: number = 0; index < table.rows.length; index++) {
            const row: TexRow = table.rows[index];
            this.start("mtr", []);
            if (row.intertext !== undefined) {
                this.start("mtd", [["columnspan", String(Math.max(1, total))], ["style", "padding: 0; text-align: left"]]);
                this.hlist(row.intertext);
                this.end("mtd");
                this.end("mtr");
                continue;
            }
            const below: number = row.depth + (index < lastRow ? row.gap : 0);
            if (tagged && leqno) {
                this.tagCell(row.tag, false, true, below);
            } else if (side) {
                this.tagCell(row.tag, true, true, below);
            }
            let columns: number = 0;
            for (let cell: number = 0; cell < row.cells.length; cell++) {
                const first: boolean = cell === 0 && table.display && this.fleqn && this.lineWidth !== undefined;
                this.cell(row.cells[cell], table.strut, below, first ? this.mathIndent : 0);
                columns += row.cells[cell].span;
            }
            for (; columns < table.columns; columns++) {
                this.empty("mtd", [["style", "padding: 0" + (below > 0 ? "; padding-block-end: " + this.length(below, "rem") : "")]]);
            }
            if (tagged && !leqno) {
                this.tagCell(row.tag, false, false, below);
            } else if (side) {
                this.tagCell(row.tag, true, false, below);
            }
            this.end("mtr");
        }
        this.end("mtable");
    }

    private cell(cell: TexCell, strut: readonly [number, number] | undefined, below: number, indent: number): void {
        const attributes: Attributes = [];
        if (cell.span > 1) {
            attributes.push(["columnspan", String(cell.span)]);
        }
        if (cell.style >= 0) {
            attributes.push(["displaystyle", cell.style === 0 ? "true" : "false"], ["scriptlevel", String(Math.max(0, cell.style - 1))]);
        }
        const styles: Array<string> = ["text-align: " + cell.align, "padding-block: 0", "padding-inline-start: " + this.length(cell.paddingStart + indent, "rem"),
            "padding-inline-end: " + this.length(cell.paddingEnd, "rem")];
        if (below > 0) {
            styles.push("padding-block-end: " + this.length(below, "rem"));
        }
        if (cell.width !== undefined) {
            styles.push("width: " + this.length(cell.width, "rem"));
        }
        if (cell.borderStart !== undefined) {
            styles.push("border-inline-start: " + cell.borderStart);
        }
        if (cell.borderEnd !== undefined) {
            styles.push("border-inline-end: " + cell.borderEnd);
        }
        if (cell.borderTop !== undefined) {
            styles.push("border-block-start: " + cell.borderTop);
        }
        if (cell.borderBottom !== undefined) {
            styles.push("border-block-end: " + cell.borderBottom);
        }
        attributes.push(["style", styles.join("; ")]);
        this.start("mtd", attributes);
        if (strut !== undefined) {
            this.empty("mspace", [["height", this.length(strut[0], "rem")], ["depth", this.length(strut[1], "rem")]]);
        }
        const version: string = this.version;
        const count: number = this.count;
        this.version = cell.version ?? version;
        this.count = cell.fonts ?? count;
        if (cell.list !== undefined) {
            this.list(cell.list, cell.style >= 0 ? cell.style : 1, false);
        }
        if (cell.text !== undefined) {
            this.hlist(cell.text);
        }
        this.version = version;
        this.count = count;
        this.end("mtd");
    }
}
