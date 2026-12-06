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

import type { TexMacros } from "./TexMacros.js";
import type { TexAtom, TexClass, TexFontAlphabet, TexFontRange, TexGraphicBox, TexHItem, TexHList, TexList, TexMacro, TexMathFont, TexMeaning, TexNode, TexNucleus,
    TexRegisterKind, TexTable, TexToken } from "./TexNodes.js";
import type { TexTarget } from "./TexParser.js";
import { TexParser } from "./TexParser.js";
import { TexState } from "./TexState.js";
import type { TexSymbol } from "./TexSymbols.js";
import { TexTokenizer } from "./TexTokenizer.js";

const CONTROL: number = TexTokenizer.CONTROL;
const UNITY: number = 65536;
const DEFINITIONS: ReadonlyArray<string> = ["newcommand", "renewcommand", "providecommand", "DeclareRobustCommand", "newenvironment", "renewenvironment",
    "@ifdefinable", "newcount", "newdimen", "newskip", "newmuskip", "newtoks", "newbox", "newif", "@latexerror", "@foreigncommand", "@envundefined", "@badend",
    "@badmath", "documentclass", "usepackage", "document", "enddocument", "leavevmode", "newline", "nobreakspace", "@vspace", "setmathfont", "today"];
const BOXES: ReadonlyArray<string> = ["text", "mbox", "makebox", "framebox", "fbox", "raisebox", "rule", "parbox", "phantom", "hphantom", "vphantom", "smash",
    "llap", "rlap", "clap", "mathllap", "mathrlap", "mathclap", "lefteqn", "strut", "color", "textcolor", "colorbox", "fcolorbox", "definecolor", "colorlet",
    "pagecolor", "rotatebox", "reflectbox", "scalebox", "resizebox", "includegraphics", "cancel", "bcancel", "xcancel", "cancelto", "verb"];
const NOT_HORIZONTAL: ReadonlySet<string> = new Set<string>(["color", "definecolor", "colorlet", "pagecolor"]);
const FONTS: ReadonlyMap<string, readonly [number, number]> = new Map<string, readonly [number, number]>([["rmfamily", [~48, 0]], ["sffamily", [~48, 16]],
    ["ttfamily", [~48, 32]], ["bfseries", [~1, 1]], ["mdseries", [~1, 0]], ["itshape", [~14, 2]], ["slshape", [~14, 4]], ["scshape", [~14, 8]], ["upshape", [~14, 0]],
    ["normalfont", [0, 0]]]);
const OLD_FONTS: ReadonlyMap<string, readonly [string, number]> = new Map<string, readonly [string, number]>([["rm", ["rmfamily", 0]], ["sf", ["sffamily", 6]],
    ["tt", ["ttfamily", 7]], ["bf", ["bfseries", 5]], ["it", ["itshape", 4]], ["sl", ["slshape", -1]], ["sc", ["scshape", -1]], ["cal", ["", 2]], ["mit", ["", 1]]]);
const SIZES: ReadonlyArray<string> = ["tiny", "scriptsize", "footnotesize", "small", "normalsize", "large", "Large", "LARGE", "huge", "Huge"];
const SIZE_TABLES: ReadonlyMap<number, ReadonlyArray<readonly [number, number]>> = new Map<number, ReadonlyArray<readonly [number, number]>>([
    [10, [[5, 6], [7, 8], [8, 9.5], [9, 11], [10, 12], [12, 14], [14.4, 18], [17.28, 22], [20.74, 25], [24.88, 30]]],
    [10.95, [[6, 7], [8, 9.5], [9, 11], [10, 12], [10.95, 13.6], [12, 14], [14.4, 18], [17.28, 22], [20.74, 25], [24.88, 30]]],
    [12, [[6, 7], [8, 9.5], [10, 12], [10.95, 13.6], [12, 14.5], [14.4, 18], [17.28, 22], [20.74, 25], [24.88, 30], [24.88, 30]]]]);
const MATH_SIZES: ReadonlyMap<number, readonly [number, number]> = new Map<number, readonly [number, number]>([[5, [5, 5]], [6, [5, 5]], [7, [5, 5]],
    [8, [6, 5]], [9, [6, 5]], [10, [7, 5]], [10.95, [8, 6]], [12, [8, 6]], [14.4, [10, 7]], [17.28, [12, 10]], [20.74, [14.4, 12]], [24.88, [20.74, 17.28]]]);
const ALPHABETS: ReadonlyMap<string, number> = new Map<string, number>([["mathrm", 0], ["mathnormal", 1], ["mathcal", 2], ["mathit", 4], ["mathbf", 5],
    ["mathsf", 6], ["mathtt", 7], ["mathbb", 8], ["mathfrak", 9], ["mathscr", 10], ["mathbfit", 11], ["mathbfsf", 12], ["mathsfit", 13], ["mathbfsfit", 14],
    ["mathbffrak", 15], ["symrm", 0], ["symnormal", 1], ["symcal", 2], ["symit", 4], ["symbf", 5], ["symsf", 6], ["symtt", 7], ["symbb", 8], ["symfrak", 9],
    ["symscr", 10], ["symbfit", 11], ["symbfsf", 12], ["symsfit", 13], ["symbfsfit", 14], ["symbffrak", 15]]);
const BIG: ReadonlyMap<string, readonly [number, TexClass]> = new Map<string, readonly [number, TexClass]>([["big", [1, "ord"]], ["Big", [1.5, "ord"]],
    ["bigg", [2, "ord"]], ["Bigg", [2.5, "ord"]], ["bigl", [1, "open"]], ["Bigl", [1.5, "open"]], ["biggl", [2, "open"]], ["Biggl", [2.5, "open"]],
    ["bigr", [1, "close"]], ["Bigr", [1.5, "close"]], ["biggr", [2, "close"]], ["Biggr", [2.5, "close"]], ["bigm", [1, "rel"]], ["Bigm", [1.5, "rel"]],
    ["biggm", [2, "rel"]], ["Biggm", [2.5, "rel"]]]);
const EXTENSIBLE: ReadonlyMap<string, readonly [number, string]> = new Map<string, readonly [number, string]>([["xrightarrow", [0x2192, "0359"]],
    ["xleftarrow", [0x2190, "3095"]], ["xleftrightarrow", [0x2194, "3399"]], ["xLeftarrow", [0x21D0, "0099"]], ["xRightarrow", [0x21D2, "0359"]],
    ["xLeftrightarrow", [0x21D4, "0099"]], ["xhookleftarrow", [0x21A9, "3095"]], ["xhookrightarrow", [0x21AA, "0395"]], ["xmapsto", [0x21A6, "0395"]],
    ["xrightharpoonup", [0x21C0, "0359"]], ["xrightharpoondown", [0x21C1, "0359"]], ["xleftharpoonup", [0x21BC, "3095"]], ["xleftharpoondown", [0x21BD, "3095"]],
    ["xleftrightharpoons", [0x21CB, "3999"]], ["xrightleftharpoons", [0x21CC, "3999"]]]);
const WIDE_ARROWS: ReadonlyMap<string, readonly [number, boolean]> = new Map<string, readonly [number, boolean]>([["overrightarrow", [0x2192, false]],
    ["overleftarrow", [0x2190, false]], ["overleftrightarrow", [0x2194, false]], ["underrightarrow", [0x2192, true]], ["underleftarrow", [0x2190, true]],
    ["underleftrightarrow", [0x2194, true]]]);
const TEXT_ACCENTS: ReadonlyMap<string, number> = new Map<string, number>([["'", 0x301], ["`", 0x300], ["^", 0x302], ["\"", 0x308], ["~", 0x303], ["=", 0x304],
    [".", 0x307], ["u", 0x306], ["v", 0x30C], ["H", 0x30B], ["c", 0x327], ["d", 0x323], ["b", 0x331], ["r", 0x30A], ["k", 0x328], ["t", 0x361]]);
const SPACING_ACCENTS: ReadonlyMap<number, number> = new Map<number, number>([[0x300, 0x60], [0x301, 0xB4], [0x302, 0x5E], [0x303, 0x2DC], [0x304, 0xAF],
    [0x306, 0x2D8], [0x307, 0x2D9], [0x308, 0xA8], [0x30A, 0x2DA], [0x30B, 0x2DD], [0x30C, 0x2C7], [0x327, 0xB8], [0x328, 0x2DB]]);
const BOTTOM_ACCENTS: ReadonlySet<string> = new Set<string>(["c", "d", "b", "k"]);
const MATH_COMMANDS: ReadonlyArray<string> = ["boldsymbol", "bm", "pmb", "sqrtsign", "@root", "overset", "underset", "not", "dots", "cdots", "dotso", "dotsc",
    "sideset", "prescript", "DeclarePairedDelimiter", "@pdelim", "boldmath", "unboldmath", "mathversion", "fontsize", "tag", "notag", "nonumber", "label",
    "ref", "pageref"];
const SUPPORTED_PACKAGES: ReadonlySet<string> = new Set<string>(["amsmath", "amsopn", "amsbsy", "amstext", "amssymb", "amsfonts", "amsxtra", "amscd", "amsgen",
    "mathtools", "stmaryrd", "mathrsfs", "esint", "wasysym", "txfonts", "pxfonts", "bm", "cancel", "color", "xcolor", "graphicx", "graphics", "inputenc",
    "fontenc", "array", "unicode-math", "fontspec"]);
const CLASSES: ReadonlySet<string> = new Set<string>(["article", "report", "book", "minimal", "standalone"]);
const PAPERS: ReadonlyMap<string, readonly [string, string]> = new Map<string, readonly [string, string]>([["letterpaper", ["8.5in", "11in"]],
    ["a4paper", ["210mm", "297mm"]], ["a5paper", ["148mm", "210mm"]], ["b5paper", ["176mm", "250mm"]], ["legalpaper", ["8.5in", "14in"]],
    ["executivepaper", ["7.25in", "10.5in"]]]);
const CLASS_SIZES: ReadonlyMap<string, readonly [number, number, number]> = new Map<string, readonly [number, number, number]>([["10pt", [10, 12, 345]],
    ["11pt", [10.95, 13.6, 360]], ["12pt", [12, 14.5, 390]]]);
const RIGHT_DELIMITERS: ReadonlySet<string> = new Set<string>(["rbrack", "}", "rbrace", "rangle", "rceil", "rfloor", "rgroup", "rmoustache", "right", "bigr",
    "biggr", "Bigr", "Biggr", "rvert", "rVert"]);
const NAMED_RANGES: ReadonlySet<string> = new Set<string>(["up", "it", "bb", "bbit", "scr", "cal", "bfcal", "frak", "tt", "sfup", "sfit", "bfup", "bfit", "bfscr",
    "bffrak", "bfsfup", "bfsfit"]);
const INPUT_ALPHABETS: ReadonlySet<string> = new Set<string>(["bf", "sf", "bfsf"]);
const RANGE_CLASSES: ReadonlyMap<string, string> = new Map<string, string>([["mathord", "ord"], ["mathalpha", "alpha"], ["mathbin", "bin"], ["mathrel", "rel"],
    ["mathpunct", "punct"], ["mathop", "op"], ["mathopen", "open"], ["mathclose", "close"], ["mathfence", "fence"], ["mathover", "over"], ["mathunder", "under"],
    ["mathaccent", "accent"], ["mathaccentoverlay", "accentoverlay"], ["mathbotaccent", "botaccent"], ["mathaccentwide", "accentwide"],
    ["mathbotaccentwide", "botaccentwide"]]);
const NO_MAIN_FONT: string = "No main maths font has been set up yet.\nIf you simply want \u{2018}the default\u{2019}, use:\n    \\setmathfont{latinmodern-math.otf}";
const RANGE_NOT_BF_SF: string = "Range alphabets cannot include alphabets referring to `bf`, `sf`, or `bfsf` since they relate to input commands not output glyphs. "
    + "Use `bfit` or `bfup` (etc.) to specify which.";
const LAST_SLOT: number = 0x10FFFF;
const BINARY_CHARACTERS: string = "+=<>-*:";
const MONTHS: ReadonlyArray<string> = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NUMBER: RegExp = /^[-+]?(\d+\.?\d*|\.\d+)$/;

export class TexCommands {

    private readonly parser: TexParser;
    private readonly delimiters: Map<string, readonly [ReadonlyArray<TexToken>, ReadonlyArray<TexToken>]> =
        new Map<string, readonly [ReadonlyArray<TexToken>, ReadonlyArray<TexToken>]>();

    constructor(parser: TexParser) {
        this.parser = parser;
    }

    names(): ReadonlyArray<string> {
        return [...DEFINITIONS, ...BOXES, ...FONTS.keys(), ...OLD_FONTS.keys(), ...SIZES, ...ALPHABETS.keys(), ...BIG.keys(), ...EXTENSIBLE.keys(),
            ...WIDE_ARROWS.keys(), ...TEXT_ACCENTS.keys(), ...MATH_COMMANDS, "em"];
    }

    run(name: string, token: TexToken, target: TexTarget): string | undefined {
        if (FONTS.has(name) || name === "em") {
            this.fontShape(name, target);
        } else if (OLD_FONTS.has(name)) {
            this.oldFont(name, target);
        } else if (SIZES.includes(name)) {
            this.fontSize(name, target);
        } else if (ALPHABETS.has(name)) {
            this.alphabet(name, token, target);
        } else if (BIG.has(name)) {
            this.big(name, token, target);
        } else if (EXTENSIBLE.has(name)) {
            this.extensible(name, token, target);
        } else if (WIDE_ARROWS.has(name)) {
            this.wideArrow(name, token, target);
        } else if (TEXT_ACCENTS.has(name)) {
            this.textAccent(name, token, target);
        } else if (DEFINITIONS.includes(name)) {
            this.definition(name, token, target);
        } else if (BOXES.includes(name)) {
            this.box(name, token, target);
        } else {
            this.mathCommand(name, token, target);
        }
        return undefined;
    }

    private group(tokens: ReadonlyArray<TexToken>): Array<TexToken> {
        return [{ category: TexTokenizer.LEFT_BRACE, text: "{" }, ...tokens, { category: TexTokenizer.RIGHT_BRACE, text: "}" }];
    }

    private other(text: string): TexToken {
        return { category: TexTokenizer.OTHER, text };
    }

    private argumentText(name: string): string {
        return this.parser.expandText(this.parser.macros.readArgument(name)).trim();
    }

    private optionList(tokens: ReadonlyArray<TexToken> | undefined): Array<string> {
        // keyval.dtx, \KV@do: each item is a delimited argument that ends at a comma, so a comma inside braces stays in its item;
        // \KV@@sp@def takes away the spaces around it.
        if (tokens === undefined) {
            return [];
        }
        const macros: TexMacros = this.parser.macros;
        const items: Array<string> = [];
        let item: string = "";
        let depth: number = 0;
        for (const token of [...macros.expandedTokens(tokens), this.other(",")]) {
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            }
            if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === ",") {
                if (item.trim() !== "") {
                    items.push(item.trim());
                }
                item = "";
            } else {
                item += macros.tokenText(token);
            }
        }
        return items;
    }

    private unbraced(value: string): string {
        // keyval.dtx, \KV@@sp@def: one brace group around the whole value is taken away, and only one.
        if (!value.startsWith("{") || !value.endsWith("}")) {
            return value;
        }
        let depth: number = 0;
        for (let index: number = 0; index < value.length - 1; index++) {
            if (value.charAt(index) === "{") {
                depth++;
            } else if (value.charAt(index) === "}" && --depth === 0) {
                return value;
            }
        }
        return value.substring(1, value.length - 1);
    }

    private controlToken(tokens: ReadonlyArray<TexToken>): TexToken | undefined {
        const significant: ReadonlyArray<TexToken> = tokens.filter((item: TexToken) => item.category !== TexTokenizer.SPACER);
        if (significant.length !== 1 || (significant[0].category !== CONTROL && significant[0].category !== TexTokenizer.ACTIVE)) {
            return undefined;
        }
        return significant[0];
    }

    private isRelax(meaning: TexMeaning | undefined): boolean {
        return meaning !== undefined && meaning.type === "primitive" && meaning.name === "relax" && meaning.code === 0;
    }

    private definable(command: TexToken): boolean {
        // ltdefns.dtx, \@ifdefinable: undefined or \relax, and neither \relax itself nor a name that starts with "end".
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(command);
        return (meaning === undefined || this.isRelax(meaning)) && command.text !== "relax" && !command.text.startsWith("end");
    }

    private isUndefined(command: TexToken): boolean {
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(command);
        return meaning === undefined || this.isRelax(meaning);
    }

    private length(text: string): number {
        return this.parser.rem(this.parser.dimension(this.parser.tokenize(text)));
    }

    private points(tokens: ReadonlyArray<TexToken>): number {
        // ltfssbas.dtx, \@defaultunits: a bare number given to \fontsize is in points.
        const text: string = this.parser.expandText(tokens).trim();
        return this.parser.dimension(this.parser.tokenize(NUMBER.test(text) ? text + "pt" : text)) / UNITY;
    }

    private definition(name: string, token: TexToken, target: TexTarget): void {
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        switch (name) {
            case "newcommand":
            case "renewcommand":
            case "providecommand":
            case "DeclareRobustCommand":
                this.newCommand(name);
                return;
            case "newenvironment":
            case "renewenvironment":
                this.newEnvironment(name);
                return;
            case "@ifdefinable": {
                // ltdefns.dtx: the code runs only if the name may be defined.
                const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
                const code: Array<TexToken> = macros.readArgument(name);
                if (command === undefined) {
                    parser.problem("Missing control sequence inserted");
                } else if (this.definable(command)) {
                    macros.backList(code);
                } else {
                    parser.problem("Command " + macros.tokenText(command) + " already defined");
                }
                return;
            }
            case "newcount":
            case "newdimen":
            case "newskip":
            case "newmuskip":
            case "newtoks":
            case "newbox":
                this.allocate(name);
                return;
            case "newif":
                this.newIf();
                return;
            case "@latexerror":
                parser.problem(this.argumentText(name));
                return;
            case "@foreigncommand":
                // amsmath.dtx: \over and its relatives still work, with a warning.
                parser.problem("Foreign command \\" + this.argumentText(name) + "; \\frac or \\genfrac should be used instead");
                return;
            case "@envundefined": {
                const environment: string = this.argumentText(name);
                parser.problem("Environment " + environment + " undefined");
                parser.appendNucleus(target, { kind: "error", text: "\\begin{" + environment + "}" });
                return;
            }
            case "@badend": {
                // ltmiscen.dtx, \@checkend: LaTeX stops on an \end that does not match its \begin.
                const environment: string = this.argumentText(name);
                const current: string = parser.expandText([parser.control("@currenvir")]);
                const line: string = parser.expandText([parser.control("@currenvline")]);
                throw new Error("\\begin{" + current + "} on input line " + line + " ended by \\end{" + environment + "}");
            }
            case "@badmath":
                parser.problem("Bad math environment delimiter");
                return;
            case "documentclass":
                this.documentClass();
                return;
            case "usepackage":
                this.usePackage(token);
                return;
            case "document":
                if (parser.inDocument) {
                    parser.problem("Can be used only in preamble");
                }
                parser.inDocument = true;
                return;
            case "enddocument":
                parser.finished = true;
                return;
            case "leavevmode":
                parser.beginParagraph(token, target);
                return;
            case "newline":
                this.newline(target);
                return;
            case "nobreakspace":
                // ltspace.dtx: ~ is \leavevmode\nobreak\ , an interword space where no line breaks.
                if (parser.beginParagraph(token, target)) {
                    return;
                }
                if (target.math !== undefined) {
                    parser.space(target, 0.333334 * parser.size() / 10, "rem");
                } else {
                    parser.space(target, 0.333334, "em");
                }
                return;
            case "@vspace":
                // Space between lines has no place in a formula image; the length is still read and checked.
                parser.glue(macros.readArgument(name));
                return;
            case "setmathfont":
                this.setMathFont();
                return;
            default: {
                if (parser.beginParagraph(token, target)) {
                    return;
                }
                // ltdefns.dtx: \today is the month name, the day and the year of the run.
                const date: Date = new Date();
                macros.backList(macros.stringTokens(MONTHS[date.getMonth()] + " " + date.getDate() + ", " + date.getFullYear()));
                return;
            }
        }
    }

    private newCommand(name: string): void {
        // ltdefns.dtx: \newcommand*{\cs}[n][default]{body}; without the star the macro is \long.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const star: boolean = macros.readStar();
        const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
        const count: Array<TexToken> | undefined = macros.readOptional(name);
        let parameters: number = count === undefined ? 0 : parser.integer(count);
        if (parameters < 0 || parameters > 9) {
            parser.problem("Illegal parameter number in definition of " + (command === undefined ? "" : macros.tokenText(command)));
            parameters = 0;
        }
        const optional: Array<TexToken> | undefined = parameters > 0 ? macros.readOptional(name) : undefined;
        const [delimiters, body]: readonly [Array<ReadonlyArray<TexToken>>, Array<TexToken>, boolean] = macros.scanToks(command?.text ?? name, true, false, parameters);
        if (command === undefined) {
            parser.problem("Missing control sequence inserted");
            return;
        }
        if (name === "newcommand" && !this.definable(command)) {
            parser.problem("Command " + macros.tokenText(command) + " already defined");
            return;
        }
        const missing: boolean = this.isUndefined(command);
        if (name === "renewcommand" && missing) {
            parser.problem(macros.tokenText(command) + " undefined");
        }
        if (name === "providecommand" && !missing) {
            return;
        }
        const macro: TexMacro = { type: "macro", delimiters, brace: false, body, long: !star, outer: false, protected: name === "DeclareRobustCommand" };
        if (optional !== undefined) {
            macro.optional = optional;
        }
        macros.defineToken(command, macro, macros.isGlobal(false));
    }

    private newEnvironment(name: string): void {
        // ltdefns.dtx: \newenvironment{name}[n][default]{begin}{end} defines \name and \endname.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const star: boolean = macros.readStar();
        const environment: string = this.argumentText(name);
        const count: Array<TexToken> | undefined = macros.readOptional(name);
        const parameters: number = count === undefined ? 0 : Math.max(0, Math.min(9, parser.integer(count)));
        const optional: Array<TexToken> | undefined = parameters > 0 ? macros.readOptional(name) : undefined;
        const [delimiters, begin]: readonly [Array<ReadonlyArray<TexToken>>, Array<TexToken>, boolean] = macros.scanToks(environment, true, false, parameters);
        const end: Array<TexToken> = macros.scanToks("end" + environment, true, false, 0)[1];
        const command: TexToken = parser.control(environment);
        const missing: boolean = this.isUndefined(command);
        if (name === "newenvironment" && !missing) {
            parser.problem("Environment " + environment + " already defined");
            return;
        }
        if (name === "renewenvironment" && missing) {
            parser.problem("Environment " + environment + " undefined");
        }
        const macro: TexMacro = { type: "macro", delimiters, brace: false, body: begin, long: !star, outer: false, protected: false };
        if (optional !== undefined) {
            macro.optional = optional;
        }
        const global: boolean = macros.isGlobal(false);
        macros.defineToken(command, macro, global);
        macros.defineToken(parser.control("end" + environment), { type: "macro", delimiters: [[]], brace: false, body: end, long: !star, outer: false,
            protected: false }, global);
    }

    private allocate(name: string): void {
        // ltalloc.dtx: each \new... takes the next free register of its kind, globally; e-TeX's registers from 256 on.
        const macros: TexMacros = this.parser.macros;
        const command: TexToken = macros.getRToken(name);
        const index: number = macros.allocate(name, 256);
        if (name === "newbox") {
            macros.defineToken(command, { type: "chardef", value: index }, true);
            return;
        }
        const kinds: Readonly<Record<string, TexRegisterKind>> = { newcount: "int", newdimen: "dimen", newskip: "glue", newmuskip: "mu", newtoks: "toks" };
        const kind: TexRegisterKind = kinds[name];
        macros.defineToken(command, { type: "register", kind, key: macros.registerKey(kind, index) }, true);
    }

    private newIf(): void {
        // plain.tex: \newif\ifname makes \ifname false and defines \nametrue and \namefalse to \let it.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const command: TexToken = macros.getRToken("newif");
        if (!command.text.startsWith("if")) {
            parser.problem("Use of \\newif doesn't match its definition");
            return;
        }
        const base: string = command.text.substring(2);
        const global: boolean = macros.isGlobal(false);
        macros.defineToken(command, { type: "primitive", name: "iffalse", code: 0 }, global);
        for (const value of ["true", "false"]) {
            macros.defineToken(parser.control(base + value), { type: "macro", delimiters: [[]], brace: false,
                body: [parser.control("let"), command, parser.control("if" + value)], long: false, outer: false, protected: false }, global);
        }
    }

    private documentClass(): void {
        // classes.dtx: the size option gives the font size, the baseline skip and the line length; the text is never wider than
        // the paper less 2in, two columns share it with \columnsep between them, and \textwidth is a whole number of points.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        if (parser.inDocument) {
            parser.problem("Can be used only in preamble");
            return;
        }
        if (parser.classLoaded) {
            parser.problem("Two \\documentclass or \\documentstyle commands");
            return;
        }
        const options: ReadonlyArray<string> = this.optionList(macros.readOptional("documentclass"));
        let name: string = this.argumentText("documentclass");
        macros.readOptional("documentclass");
        if (!CLASSES.has(name)) {
            parser.problem("File `" + name + ".cls' not found");
            name = "article";
        }
        parser.classLoaded = true;
        let size: readonly [number, number, number] = CLASS_SIZES.get("10pt") as readonly [number, number, number];
        let twocolumn: boolean = false;
        let paper: readonly [string, string] = PAPERS.get("letterpaper") as readonly [string, string];
        let landscape: boolean = false;
        for (const option of name === "minimal" ? [] : options) {
            const classSize: readonly [number, number, number] | undefined = CLASS_SIZES.get(option);
            const paperSize: readonly [string, string] | undefined = PAPERS.get(option);
            if (classSize !== undefined) {
                size = classSize;
            } else if (paperSize !== undefined) {
                paper = paperSize;
            } else if (option === "twocolumn" || option === "onecolumn") {
                twocolumn = option === "twocolumn";
            } else if (option === "landscape") {
                landscape = true;
            } else if (option === "fleqn") {
                parser.fleqn = true;
            } else if (option === "leqno") {
                parser.leqno = true;
            }
        }
        const paperWidth: number = parser.dimension(parser.tokenize(landscape ? paper[1] : paper[0]));
        const paperHeight: number = parser.dimension(parser.tokenize(landscape ? paper[0] : paper[1]));
        const [fontSize, skip, line]: readonly [number, number, number] = size;
        parser.baseSize = fontSize;
        const available: number = paperWidth - parser.dimension(parser.tokenize("2in"));
        let textWidth: number = Math.floor(Math.min(available, (twocolumn ? 2 : 1) * line * UNITY) / UNITY) * UNITY;
        let parindent: number = twocolumn ? fontSize * UNITY : (fontSize === 12 ? 18 : (fontSize === 10 ? 15 : 17)) * UNITY;
        if (name === "minimal") {
            // minimal.cls: \textwidth is 6.5in; the kernel's \parindent of 20pt stays.
            textWidth = parser.dimension(parser.tokenize("6.5in"));
            parindent = 20 * UNITY;
        } else if (name === "standalone") {
            // standalone.cls sets its content in one box of its natural width, without paragraph indentation.
            parindent = 0;
        }
        const columnWidth: number = twocolumn ? Math.round((textWidth - parser.state.integer("columnsep")) / 2) : textWidth;
        const mathIndent: number = (twocolumn ? 2 : 2.5) * fontSize * UNITY;
        const registers: ReadonlyArray<readonly [string, number]> = [["paperwidth", paperWidth], ["paperheight", paperHeight], ["textwidth", textWidth],
            ["columnwidth", columnWidth], ["linewidth", columnWidth], ["hsize", columnWidth], ["parindent", parindent], ["mathindent", mathIndent]];
        for (const [register, value] of registers) {
            parser.state.define(parser.state.registers, register, value, true);
        }
        parser.state.define(parser.state.registers, "@size", fontSize, true);
        parser.state.define(parser.state.registers, "baselineskip", { width: Math.round(skip * UNITY), stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }, true);
        parser.parindent = parser.rem(parindent);
        parser.mathIndent = parser.rem(mathIndent);
        if (name !== "standalone") {
            parser.lineWidth = parser.rem(columnWidth);
        }
    }

    private usePackage(token: TexToken): void {
        // ltclass.dtx: \usepackage[options]{list}[version] belongs in the preamble after \documentclass, which \RequirePackage
        // may precede; a package of the list is part of this engine, any other cannot be loaded.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const options: ReadonlyArray<string> = this.optionList(macros.readOptional("usepackage"));
        const packages: ReadonlyArray<string> = this.optionList(macros.readArgument("usepackage"));
        macros.readOptional("usepackage");
        if (parser.inDocument) {
            parser.problem("Can be used only in preamble");
            return;
        }
        if (!parser.classLoaded && token.text !== "RequirePackage") {
            parser.problem("\\usepackage before \\documentclass");
        }
        for (const name of packages) {
            if (!SUPPORTED_PACKAGES.has(name)) {
                parser.problem("File `" + name + ".sty' not found");
                continue;
            }
            if (name !== "amsmath" && name !== "mathtools") {
                continue;
            }
            for (const option of options) {
                if (option === "fleqn") {
                    parser.fleqn = true;
                } else if (option === "leqno") {
                    parser.leqno = true;
                } else if (option === "reqno") {
                    parser.leqno = false;
                }
            }
        }
    }

    private setMathFont(): void {
        // um-code-ui.dtx: \setmathfont[options]{font}[options], whose two lists are read as one, in order; um-code-fontopt.dtx:
        // version= declares the math version and sets the font for it, script-font and sscript-font default to the font itself.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const before: Array<TexToken> = macros.readOptional("setmathfont") ?? [];
        const name: string = this.argumentText("setmathfont");
        const after: Array<TexToken> = macros.readOptional("setmathfont") ?? [];
        const font: TexMathFont = { name, script: name, scriptScript: name, version: "normal", size: parser.size() };
        let range: Array<TexToken> | undefined;
        for (const option of this.items([...before, this.other(","), ...after])) {
            const equals: number = this.topLevel(option, "=");
            const key: string = macros.listText(equals < 0 ? option : option.slice(0, equals)).trim();
            const value: Array<TexToken> = equals < 0 ? [] : this.item(option.slice(equals + 1));
            if (key === "range") {
                range = value;
            } else if (key === "version") {
                font.version = parser.expandText(value).trim();
            } else if (key === "script-font") {
                font.script = parser.expandText(value).trim();
            } else if (key === "sscript-font") {
                font.scriptScript = parser.expandText(value).trim();
            }
        }
        if (range !== undefined && !parser.mathFonts.some((declared: TexMathFont) => declared.range === undefined)) {
            parser.problem(NO_MAIN_FONT);
            return;
        }
        parser.versions.add(font.version);
        if (range !== undefined) {
            font.range = this.fontRange(range);
        }
        parser.mathFonts.push(font);
    }

    private fontRange(tokens: ReadonlyArray<TexToken>): TexFontRange {
        // um-code-fontopt.dtx, \@@_mathalph_decl:nF: an item whose text, without \math and \sym, is a named range is a style, with
        // the alphabets after a slash and the style it is drawn in after ->; any other item goes to \@@_range_decl.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const math: string = macros.tokenText(parser.control("math"));
        const sym: string = macros.tokenText(parser.control("sym"));
        const slots: Array<readonly [number, number]> = [];
        const classes: Array<string> = [];
        const alphabets: Array<TexFontAlphabet> = [];
        for (const item of this.items(tokens)) {
            const arrow: number = this.arrow(item);
            const head: Array<TexToken> = arrow < 0 ? item : item.slice(0, arrow);
            const slash: number = this.topLevel(head, "/");
            const style: string = macros.listText(slash < 0 ? head : head.slice(0, slash)).split(math).join("").split(sym).join("").trim();
            if (INPUT_ALPHABETS.has(style)) {
                parser.problem(RANGE_NOT_BF_SF);
            } else if (NAMED_RANGES.has(style)) {
                // A delimited argument that is one brace group loses its braces before the list is split.
                const names: ReadonlyArray<string> = slash < 0 ? [] : this.items(this.item(head.slice(slash + 1))).map((entry: Array<TexToken>) => macros.listText(entry).trim());
                alphabets.push({ style, alphabets: names, remap: arrow < 0 ? style : macros.listText(item.slice(arrow + 2)).trim() });
            } else {
                this.rangeItem(item, slots, classes);
            }
        }
        return { slots, classes, alphabets };
    }

    private rangeItem(item: ReadonlyArray<TexToken>, slots: Array<readonly [number, number]>, classes: Array<string>): void {
        // um-code-fontopt.dtx, \@@_range_decl: a control sequence is a math class or a symbol of unicode-math-table.tex; anything
        // else is a slot, a slot and a dash, a dash and a slot, or two slots with a dash between them.
        const parser: TexParser = this.parser;
        const control: TexToken | undefined = this.controlToken(item);
        if (control !== undefined) {
            const texClass: string | undefined = RANGE_CLASSES.get(control.text);
            const symbol: TexSymbol | undefined = parser.symbols.entry(control.text);
            if (texClass !== undefined) {
                classes.push(texClass);
            } else if (symbol !== undefined) {
                slots.push([symbol.codepoint, symbol.codepoint]);
            } else {
                parser.problem("Command `" + parser.macros.listText([control]) + "` in math range is not recognised as a maths symbol. Check file "
                    + "\"unicode-math-table.tex\" for allowable commands.");
            }
            return;
        }
        const dash: number = this.topLevel(item, "-");
        if (dash < 0) {
            const slot: number = parser.integer(item);
            slots.push([slot, slot]);
            return;
        }
        const from: number = dash === 0 ? 0 : parser.integer(item.slice(0, dash));
        const to: number = dash === item.length - 1 ? LAST_SLOT : parser.integer(item.slice(dash + 1));
        slots.push([from, to]);
    }

    private items(tokens: ReadonlyArray<TexToken>): Array<Array<TexToken>> {
        // expl3's comma lists: an item ends at a comma outside braces, loses the spaces around it and one pair of braces around
        // the whole, and an empty item is dropped.
        const items: Array<Array<TexToken>> = [];
        let current: Array<TexToken> = [];
        let depth: number = 0;
        for (const token of [...tokens, this.other(",")]) {
            if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === ",") {
                const item: Array<TexToken> = this.item(current);
                if (item.length > 0) {
                    items.push(item);
                }
                current = [];
                continue;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            }
            current.push(token);
        }
        return items;
    }

    private item(tokens: ReadonlyArray<TexToken>): Array<TexToken> {
        let start: number = 0;
        let end: number = tokens.length;
        while (start < end && tokens[start].category === TexTokenizer.SPACER) {
            start++;
        }
        while (end > start && tokens[end - 1].category === TexTokenizer.SPACER) {
            end--;
        }
        if (end - start >= 2 && tokens[start].category === TexTokenizer.LEFT_BRACE && this.closingBrace(tokens, start) === end - 1) {
            return tokens.slice(start + 1, end - 1);
        }
        return tokens.slice(start, end);
    }

    private closingBrace(tokens: ReadonlyArray<TexToken>, open: number): number {
        let depth: number = 0;
        for (let index: number = open; index < tokens.length; index++) {
            if (tokens[index].category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (tokens[index].category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                return index;
            }
        }
        return -1;
    }

    private topLevel(tokens: ReadonlyArray<TexToken>, text: string): number {
        let depth: number = 0;
        for (let index: number = 0; index < tokens.length; index++) {
            const token: TexToken = tokens[index];
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            } else if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === text) {
                return index;
            }
        }
        return -1;
    }

    private arrow(tokens: ReadonlyArray<TexToken>): number {
        let depth: number = 0;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            const token: TexToken = tokens[index];
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            } else if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === "-" && tokens[index + 1].category === TexTokenizer.OTHER
                && tokens[index + 1].text === ">") {
                return index;
            }
        }
        return -1;
    }

    private newline(target: TexTarget): void {
        // ltspace.dtx: \newline is \\ without its arguments; it ends a line only in horizontal mode.
        const parser: TexParser = this.parser;
        if (target.math !== undefined || parser.macros.mode === 1) {
            parser.problem("There's no line here to end");
            return;
        }
        if (target.mode !== TexParser.HBOX) {
            (target.text as TexHList).push({ kind: "newline" });
        }
    }

    private fontShape(name: string, target: TexTarget): void {
        // ltfntcmd.dtx: each declaration changes one axis of the text font; \em turns an italic or slanted shape upright and
        // any other italic.
        const parser: TexParser = this.parser;
        if (target.math !== undefined) {
            parser.problem("Command \\" + name + " invalid in math mode");
            return;
        }
        const font: number = parser.state.integer("@font");
        if (name === "em") {
            this.fontShape((font & 6) !== 0 ? "upshape" : "itshape", target);
            return;
        }
        const [mask, bits]: readonly [number, number] = FONTS.get(name) as readonly [number, number];
        parser.state.define(parser.state.registers, "@font", (font & mask) | bits, false);
    }

    private oldFont(name: string, target: TexTarget): void {
        // ltfntcmd.dtx, \DeclareOldFontCommand: \rm, \bf and the others are \normalfont and a declaration in text and select a
        // family in math; \sl and \sc have no math family, \cal and \mit no text font.
        const parser: TexParser = this.parser;
        const [declaration, family]: readonly [string, number] = OLD_FONTS.get(name) as readonly [string, number];
        if (target.math !== undefined) {
            if (family < 0) {
                parser.problem("Command \\" + name + " invalid in math mode");
                return;
            }
            parser.state.define(parser.state.registers, "fam", family, false);
            return;
        }
        if (declaration === "") {
            return;
        }
        parser.state.define(parser.state.registers, "@font", 0, false);
        this.fontShape(declaration, target);
    }

    private fontSize(name: string, target: TexTarget): void {
        // size10.clo, size11.clo and size12.clo: the size and the baseline skip of each size command; ltfssini.dtx, \@nomath:
        // in math a size command only warns.
        const parser: TexParser = this.parser;
        if (target.math !== undefined) {
            parser.problem("Command \\" + name + " invalid in math mode");
            return;
        }
        const table: ReadonlyArray<readonly [number, number]> = SIZE_TABLES.get(parser.baseSize) ?? SIZE_TABLES.get(10) as ReadonlyArray<readonly [number, number]>;
        const [size, skip]: readonly [number, number] = table[SIZES.indexOf(name)];
        this.setSize(size, skip);
    }

    private setSize(size: number, skip: number): void {
        const parser: TexParser = this.parser;
        parser.state.define(parser.state.registers, "@size", size, false);
        parser.state.define(parser.state.registers, "baselineskip", { width: Math.round(skip * UNITY), stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }, false);
    }

    static scriptSizes(size: number): readonly [number, number] {
        // fontdef.dtx, \DeclareMathSizes: the script and scriptscript sizes of each text size; other sizes take 70% and 50%.
        return MATH_SIZES.get(size) ?? [Math.round(size * 70) / 100, Math.round(size * 50) / 100];
    }

    private alphabet(name: string, token: TexToken, target: TexTarget): void {
        // fontdef.dtx: a math alphabet is a group that selects its family; in text it is an error, and the argument stays text.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const argument: Array<TexToken> = macros.readArgument(name);
        if (target.math === undefined) {
            parser.problem(macros.tokenText(token) + " allowed only in math mode");
            macros.backList(argument);
            return;
        }
        const family: number = ALPHABETS.get(name) as number;
        macros.backList(this.group([parser.control("fam"), ...macros.stringTokens(String(family)), parser.control("relax"), ...argument]));
    }

    private big(name: string, token: TexToken, target: TexTarget): void {
        // amsmath.dtx, \bBigg@: a delimiter for a box of 1, 1.5, 2 or 2.5 times \big@size, 1.2 times the height of \strutbox,
        // in an \hbox, so that it also works in text; with l, r or m it is an opening, closing or relation atom.
        const parser: TexParser = this.parser;
        const [factor, texClass]: readonly [number, TexClass] = BIG.get(name) as readonly [number, TexClass];
        if (target.math === undefined && texClass !== "ord") {
            parser.insertDollar(token);
            return;
        }
        if (parser.beginParagraph(token, target)) {
            return;
        }
        const delimiter: string | undefined = parser.scanDelimiter();
        const points: number = parser.size();
        const box: number = factor * 1.2 * 0.7 * parser.state.glue("baselineskip").width / UNITY / points;
        // TeXbook Appendix G, rule 19: the delimiter covers \delimiterfactor/1000 of the box and leaves at most
        // \delimitershortfall of it.
        const covered: number = Math.max(box * parser.state.integer("delimiterfactor") / 1000, box - parser.state.integer("delimitershortfall") / UNITY / points);
        const nucleus: TexNucleus = { kind: "delimiter", size: covered, inline: false };
        if (delimiter !== undefined) {
            nucleus.text = delimiter;
        }
        if (target.math !== undefined) {
            target.math.push({ kind: "atom", texClass, nucleus });
            return;
        }
        parser.appendNucleus(target, { kind: "list", list: [{ kind: "atom", texClass, nucleus }] });
    }

    private extensible(name: string, token: TexToken, target: TexTarget): void {
        // amsmath.dtx and mathtools.dtx, \ext@arrow: the arrow is as wide as the wider label with #3 and #4 mu around it, the
        // labels in script style above and below it, set off by #1 and #2 mu; the whole is a relation.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            parser.insertDollar(token);
            return;
        }
        const [codepoint, digits]: readonly [number, string] = EXTENSIBLE.get(name) as readonly [number, string];
        const below: Array<TexToken> | undefined = macros.readOptional(name);
        const above: Array<TexToken> = macros.readArgument(name);
        const spaces: ReadonlyArray<number> = [...digits].map((digit: string) => Number.parseInt(digit, 10));
        const left: number = (spaces[2] + spaces[3] + spaces[0] - spaces[1]) / 2 / 18;
        const right: number = (spaces[2] + spaces[3] - spaces[0] + spaces[1]) / 2 / 18;
        const label: (tokens: ReadonlyArray<TexToken>) => TexList = (tokens: ReadonlyArray<TexToken>): TexList => [
            { kind: "space", width: left, unit: "em", fill: false }, ...parser.mathArgument(tokens), { kind: "space", width: right, unit: "em", fill: false }];
        const operator: TexAtom = { kind: "atom", texClass: "op", limits: TexParser.LIMITS, nucleus: { kind: "delimiter", text: String.fromCodePoint(codepoint),
            size: 0, inline: true } };
        if (above.length > 0) {
            operator.superscript = label(above);
        }
        if (below !== undefined && below.length > 0) {
            operator.subscript = label(below);
        }
        list.push({ kind: "atom", texClass: "rel", nucleus: { kind: "list", list: [operator] } });
    }

    private wideArrow(name: string, token: TexToken, target: TexTarget): void {
        // amsmath.dtx: \overrightarrow and its relatives put an arrow as wide as the argument above or below it.
        const parser: TexParser = this.parser;
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            parser.insertDollar(token);
            return;
        }
        const [codepoint, under]: readonly [number, boolean] = WIDE_ARROWS.get(name) as readonly [number, boolean];
        list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body: parser.mathArgument(parser.macros.readArgument(name)),
            mark: String.fromCodePoint(codepoint), stretchy: true, under } });
    }

    private textAccent(name: string, token: TexToken, target: TexTarget): void {
        // ltoutenc.dtx: an accent command puts its mark on the first character of the argument; on an empty argument the
        // accent stands alone.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        if (parser.beginParagraph(token, target)) {
            return;
        }
        const argument: Array<TexToken> = macros.readArgument(name);
        const code: number = TEXT_ACCENTS.get(name) as number;
        const mark: string = String.fromCodePoint(code);
        if (target.math !== undefined) {
            parser.problem("Command \\" + name + " invalid in math mode");
            target.math.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body: parser.mathArgument(argument), mark, stretchy: false,
                under: BOTTOM_ACCENTS.has(name) } });
            return;
        }
        if (argument.length === 0) {
            const spacing: number | undefined = SPACING_ACCENTS.get(code);
            if (spacing !== undefined) {
                macros.backInput(this.other(String.fromCodePoint(spacing)));
                return;
            }
            parser.setAccent(mark);
            macros.backInput(this.other("\u{A0}"));
            return;
        }
        parser.setAccent(mark);
        macros.backList(argument);
    }

    private box(name: string, token: TexToken, target: TexTarget): void {
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        if (!NOT_HORIZONTAL.has(name) && parser.beginParagraph(token, target)) {
            return;
        }
        switch (name) {
            case "text":
                this.text(target);
                return;
            case "mbox":
                parser.appendNucleus(target, { kind: "text", items: parser.textArgument(macros.readArgument(name), TexParser.HBOX) });
                return;
            case "makebox":
            case "framebox":
                this.makebox(name, target);
                return;
            case "fbox":
                parser.appendNucleus(target, { kind: "styled", style: this.frameStyle(undefined), text: parser.textArgument(macros.readArgument(name), TexParser.HBOX) });
                return;
            case "raisebox":
                this.raisebox(target);
                return;
            case "rule":
                this.rule(target);
                return;
            case "parbox":
                this.parbox(target);
                return;
            case "phantom":
            case "hphantom":
            case "vphantom":
            case "smash":
                this.phantom(name, target);
                return;
            case "llap":
            case "rlap":
            case "clap":
            case "mathllap":
            case "mathrlap":
            case "mathclap":
            case "lefteqn":
                this.lap(name, token, target);
                return;
            case "strut": {
                // ltboxes.dtx: \strutbox is 0.7\baselineskip high and 0.3\baselineskip deep, with no width.
                const skip: number = parser.rem(parser.state.glue("baselineskip").width);
                const rule: TexNode = { kind: "rule", width: 0, height: 0.7 * skip, depth: 0.3 * skip, visible: false };
                if (target.math !== undefined) {
                    target.math.push(rule);
                } else {
                    parser.appendNucleus(target, { kind: "list", list: [rule] });
                }
                return;
            }
            case "color":
                this.color(target);
                return;
            case "textcolor": {
                // color.dtx: \textcolor[model]{color}{text} is {\color[model]{color}text}.
                const model: Array<TexToken> | undefined = macros.readOptional(name);
                const color: Array<TexToken> = macros.readArgument(name);
                const text: Array<TexToken> = macros.readArgument(name);
                const optional: Array<TexToken> = model === undefined ? [] : [this.other("["), ...model, this.other("]")];
                macros.backList(this.group([parser.control("color"), ...optional, ...this.group(color), ...text]));
                return;
            }
            case "colorbox":
            case "fcolorbox":
                this.colorbox(name, target);
                return;
            case "definecolor": {
                // xcolor.dtx: \definecolor[type]{name}{model-list}{spec-list}; the first model of a list is the one used.
                macros.readOptional(name);
                const colorName: string = this.argumentText(name);
                const model: string = this.argumentText(name).split("/")[0].trim();
                const spec: string = this.argumentText(name).split("/")[0].trim();
                if (!parser.colors.define(colorName, model, spec)) {
                    parser.problem("Undefined color model `" + model + "'");
                }
                return;
            }
            case "colorlet": {
                // xcolor.dtx: \colorlet[type]{name}[model]{expression}.
                macros.readOptional(name);
                const colorName: string = this.argumentText(name);
                macros.readOptional(name);
                const expression: string = this.argumentText(name);
                if (!parser.colors.alias(colorName, expression)) {
                    parser.problem("Undefined color `" + expression + "'");
                }
                return;
            }
            case "pagecolor":
                this.colorValue(name);
                return;
            case "rotatebox":
            case "reflectbox":
            case "scalebox":
            case "resizebox":
                this.graphicBox(name, target);
                return;
            case "includegraphics":
                this.includeGraphics(target);
                return;
            case "cancel":
            case "bcancel":
            case "xcancel":
            case "cancelto":
                this.cancel(name, target);
                return;
            default:
                this.verb(target);
                return;
        }
    }

    private text(target: TexTarget): void {
        // amstext.dtx: \text is \mbox in text; in math it is a \mathchoice of the text at the size of each style.
        const parser: TexParser = this.parser;
        const items: TexHList = parser.textArgument(parser.macros.readArgument("text"), TexParser.HBOX);
        if (target.math === undefined) {
            parser.appendNucleus(target, { kind: "text", items });
            return;
        }
        const size: number = parser.size();
        const [script, scriptScript]: readonly [number, number] = TexCommands.scriptSizes(size);
        const variant: (to: number) => TexList = (to: number): TexList =>
            [{ kind: "atom", texClass: "ord", nucleus: { kind: "text", items: this.resized(items, size, to) } }];
        const textList: TexList = variant(size);
        target.math.push({ kind: "choice", lists: [textList, textList, variant(script), variant(scriptScript)] });
    }

    private resized(items: TexHList, from: number, to: number): TexHList {
        // The text at the size of the style; what a size command inside it set keeps its own size.
        if (from === to) {
            return items;
        }
        return items.map((item: TexHItem): TexHItem => {
            if (item.kind === "chars" || item.kind === "hspace" || item.kind === "math") {
                return item.size === from ? { ...item, size: to } : item;
            }
            if (item.kind === "box") {
                return { ...item, size: item.size === from ? to : item.size, nucleus: this.resizedNucleus(item.nucleus, from, to) };
            }
            return item;
        });
    }

    private resizedNucleus(nucleus: TexNucleus, from: number, to: number): TexNucleus {
        if (nucleus.kind === "text") {
            return { ...nucleus, items: this.resized(nucleus.items, from, to) };
        }
        if ((nucleus.kind === "padded" || nucleus.kind === "styled") && nucleus.text !== undefined) {
            return { ...nucleus, text: this.resized(nucleus.text, from, to) };
        }
        return nucleus;
    }

    private frameStyle(color: string | undefined): string {
        // ltboxes.dtx: \fbox draws a frame of \fboxrule at \fboxsep from the text.
        const parser: TexParser = this.parser;
        return "border: " + parser.rem(parser.state.integer("fboxrule")) + "rem solid" + (color === undefined ? "" : " " + color) + "; padding: "
            + parser.rem(parser.state.integer("fboxsep")) + "rem";
    }

    private makebox(name: string, target: TexTarget): void {
        // ltboxes.dtx: \makebox[width][position]{text} sets the text flush left, flush right, centered or spread in a box of
        // that width; \framebox frames that box.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const width: Array<TexToken> | undefined = macros.readOptional(name);
        const position: Array<TexToken> | undefined = width === undefined ? undefined : macros.readOptional(name);
        const items: TexHList = parser.textArgument(macros.readArgument(name), TexParser.HBOX);
        const style: string | undefined = name === "framebox" ? this.frameStyle(undefined) : undefined;
        if (width === undefined) {
            parser.appendNucleus(target, style === undefined ? { kind: "text", items } : { kind: "styled", style, text: items });
            return;
        }
        const place: string = position === undefined ? "c" : parser.expandText(position).trim();
        const align: string = place === "l" ? "left" : (place === "r" ? "right" : (place === "s" ? "justify" : "center"));
        const cell: TexTable = this.singleCell(items, parser.rem(parser.dimension(width)), align);
        parser.appendNucleus(target, style === undefined ? cell : { kind: "styled", style, body: [{ kind: "atom", texClass: "ord", nucleus: cell }] });
    }

    private singleCell(items: TexHList, width: number, align: string): TexTable {
        return { kind: "table", rows: [{ cells: [{ text: items, span: 1, align, paddingStart: 0, paddingEnd: 0, width, style: -1 }], depth: 0, gap: 0 }],
            columns: 1, layout: "box", display: false, vertical: "baseline", pairs: 1 };
    }

    private raisebox(target: TexTarget): void {
        // ltboxes.dtx: \raisebox{distance}[height][depth]{text}.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const distance: number = parser.rem(parser.dimension(macros.readArgument("raisebox")));
        const height: Array<TexToken> | undefined = macros.readOptional("raisebox");
        const depth: Array<TexToken> | undefined = height === undefined ? undefined : macros.readOptional("raisebox");
        const items: TexHList = parser.textArgument(macros.readArgument("raisebox"), TexParser.HBOX);
        const nucleus: TexNucleus = { kind: "padded", text: items, voffset: distance, phantom: false };
        if (height !== undefined) {
            nucleus.height = parser.rem(parser.dimension(height));
        }
        if (depth !== undefined) {
            nucleus.depth = parser.rem(parser.dimension(depth));
        }
        parser.appendNucleus(target, nucleus);
    }

    private rule(target: TexTarget): void {
        // ltboxes.dtx: \rule[raise]{width}{height}.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const raise: Array<TexToken> | undefined = macros.readOptional("rule");
        const width: number = parser.rem(parser.dimension(macros.readArgument("rule")));
        const height: number = parser.rem(parser.dimension(macros.readArgument("rule")));
        const nucleus: TexNucleus = { kind: "padded", body: [{ kind: "rule", width, height, depth: 0, visible: true }], phantom: false };
        if (raise !== undefined) {
            nucleus.voffset = parser.rem(parser.dimension(raise));
        }
        parser.appendNucleus(target, nucleus);
    }

    private parbox(target: TexTarget): void {
        // ltboxes.dtx: \parbox[position][height][inner]{width}{text} is a box of paragraphs of that width, without indentation.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const position: Array<TexToken> | undefined = macros.readOptional("parbox");
        const height: Array<TexToken> | undefined = position === undefined ? undefined : macros.readOptional("parbox");
        if (height !== undefined) {
            parser.dimension(height);
            macros.readOptional("parbox");
        }
        const width: number = parser.rem(parser.dimension(macros.readArgument("parbox")));
        const indent: number = parser.parindent;
        parser.parindent = 0;
        const items: TexHList = parser.textArgument(macros.readArgument("parbox"), TexParser.VBOX);
        parser.parindent = indent;
        const cell: TexTable = this.singleCell(items, width, "left");
        const place: string = position === undefined ? "c" : parser.expandText(position).trim();
        cell.vertical = place === "t" ? "top" : (place === "b" ? "bottom" : "center");
        parser.appendNucleus(target, cell);
    }

    private phantom(name: string, target: TexTarget): void {
        // ltmath.dtx and amsmath.dtx: \phantom keeps the size of its argument and nothing else, \hphantom only its width,
        // \vphantom only its height and depth; \smash, \smash[t] and \smash[b] take away both, the height, or the depth.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const side: Array<TexToken> | undefined = name === "smash" ? macros.readOptional(name) : undefined;
        const argument: Array<TexToken> = macros.readArgument(name);
        const nucleus: TexNucleus = { kind: "padded", phantom: name !== "smash" };
        if (target.math !== undefined) {
            nucleus.body = parser.mathArgument(argument);
        } else {
            nucleus.text = parser.textArgument(argument, TexParser.HBOX);
        }
        if (name === "vphantom") {
            nucleus.width = 0;
        } else if (name === "hphantom") {
            nucleus.height = 0;
            nucleus.depth = 0;
        } else if (name === "smash") {
            const which: string = side === undefined ? "" : parser.expandText(side).trim();
            if (which !== "b") {
                nucleus.height = 0;
            }
            if (which !== "t") {
                nucleus.depth = 0;
            }
        }
        parser.appendNucleus(target, nucleus);
    }

    private lap(name: string, token: TexToken, target: TexTarget): void {
        // plain.tex \llap and \rlap and mathtools.dtx \clap are boxes of no width with the text to the left of the point, to its
        // right, or centered on it; mathtools' \mathllap and the others take math and work only in math; ltmath.dtx \lefteqn is
        // \rlap of a display-style formula.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const argument: Array<TexToken> = macros.readArgument(name);
        if (name.startsWith("math") && target.math === undefined) {
            macros.backList(this.group(argument));
            parser.insertDollar(token);
            return;
        }
        const base: string = name.startsWith("math") ? name.substring(4) : (name === "lefteqn" ? "rlap" : name);
        const nucleus: TexNucleus = { kind: "padded", width: 0, shift: base === "llap" ? -100 : (base === "clap" ? -50 : 0), phantom: false };
        if (name === "lefteqn") {
            nucleus.body = [{ kind: "style", style: 0 }, ...parser.mathArgument(argument)];
        } else if (name.startsWith("math")) {
            nucleus.body = parser.mathArgument(argument);
        } else {
            nucleus.text = parser.textArgument(argument, TexParser.HBOX);
        }
        parser.appendNucleus(target, nucleus);
    }

    private colorValue(name: string): string | undefined {
        // color.dtx and xcolor.dtx: a color is a name or an expression, or a model in brackets and its values.
        return this.colorSpecification(this.parser.macros.readOptional(name), this.argumentText(name));
    }

    private colorSpecification(model: ReadonlyArray<TexToken> | undefined, value: string): string | undefined {
        const parser: TexParser = this.parser;
        if (model !== undefined) {
            const modelName: string = parser.expandText(model).trim();
            const fromModel: string | undefined = parser.colors.fromModel(modelName, value);
            if (fromModel === undefined) {
                parser.problem("Undefined color model `" + modelName + "'");
            }
            return fromModel;
        }
        const color: string | undefined = parser.colors.color(value);
        if (color === undefined) {
            parser.problem("Undefined color `" + value + "'");
        }
        return color;
    }

    private color(target: TexTarget): void {
        // color.dtx: \color sets the color for the rest of the group.
        const parser: TexParser = this.parser;
        const color: string | undefined = this.colorValue("color");
        if (color === undefined) {
            return;
        }
        parser.state.define(parser.state.registers, "@color", color, false);
        if (target.math !== undefined) {
            target.math.push({ kind: "color", color });
        }
    }

    private colorbox(name: string, target: TexTarget): void {
        // color.dtx: \colorbox{color}{text} is the text at \fboxsep from the edges of a box of that color; \fcolorbox{frame}
        // {background}{text} adds a frame of \fboxrule in the first color.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        let background: string | undefined;
        let style: string;
        if (name === "fcolorbox") {
            // xcolor.dtx, \color@fb@x: the model before the frame color is also the model of the background, unless the
            // background has a model of its own.
            const model: Array<TexToken> | undefined = macros.readOptional(name);
            const frame: string | undefined = this.colorSpecification(model, this.argumentText(name));
            const own: Array<TexToken> | undefined = macros.readOptional(name);
            background = this.colorSpecification(own ?? model, this.argumentText(name));
            style = this.frameStyle(frame);
        } else {
            background = this.colorValue(name);
            style = "padding: " + parser.rem(parser.state.integer("fboxsep")) + "rem";
        }
        const items: TexHList = parser.textArgument(macros.readArgument(name), TexParser.HBOX);
        if (background !== undefined) {
            style += "; background-color: " + background;
        }
        parser.appendNucleus(target, { kind: "styled", style, text: items });
    }

    private keys(tokens: ReadonlyArray<TexToken> | undefined): Map<string, string> {
        // graphicx.dtx: a list of key=value pairs separated by commas; a key alone is true.
        const result: Map<string, string> = new Map<string, string>();
        for (const part of this.optionList(tokens)) {
            const equals: number = part.indexOf("=");
            const key: string = (equals < 0 ? part : part.substring(0, equals)).trim();
            if (key !== "") {
                result.set(key, equals < 0 ? "true" : this.unbraced(part.substring(equals + 1).trim()));
            }
        }
        return result;
    }

    private graphicBox(name: string, target: TexTarget): void {
        // graphicx.dtx: \rotatebox[keys]{angle}{text} turns the box about its reference point unless origin, x and y say
        // otherwise; \scalebox{h}[v]{text}; \reflectbox{text}; \resizebox{w}{h}{text}, where ! keeps the proportions and the
        // star makes the height the total height.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const graphic: TexGraphicBox = { content: [], operation: name === "rotatebox" ? "rotate" : (name === "resizebox" ? "resize" : "scale"), angle: 0,
            origin: "lB", horizontal: 1, vertical: 1, totalHeight: false };
        if (name === "rotatebox") {
            const keys: Map<string, string> = this.keys(macros.readOptional(name));
            const origin: string | undefined = keys.get("origin");
            const x: string | undefined = keys.get("x");
            const y: string | undefined = keys.get("y");
            if (origin !== undefined) {
                graphic.origin = origin;
            }
            if (x !== undefined) {
                graphic.x = this.length(x);
            }
            if (y !== undefined) {
                graphic.y = this.length(y);
            }
            const angle: number = Number.parseFloat(this.argumentText(name));
            const units: number = Number.parseFloat(keys.get("units") ?? "360");
            graphic.angle = Number.isFinite(angle) && Number.isFinite(units) && units !== 0 ? angle * 360 / units : 0;
        } else if (name === "scalebox") {
            const horizontal: number = Number.parseFloat(this.argumentText(name));
            graphic.horizontal = Number.isFinite(horizontal) ? horizontal : 1;
            const vertical: Array<TexToken> | undefined = macros.readOptional(name);
            const verticalValue: number = vertical === undefined ? graphic.horizontal : Number.parseFloat(parser.expandText(vertical));
            graphic.vertical = Number.isFinite(verticalValue) ? verticalValue : graphic.horizontal;
        } else if (name === "reflectbox") {
            graphic.horizontal = -1;
        } else {
            graphic.totalHeight = macros.readStar();
            const width: string = this.argumentText(name);
            const height: string = this.argumentText(name);
            if (width !== "!") {
                graphic.width = this.length(width);
            }
            if (height !== "!") {
                graphic.height = this.length(height);
            }
        }
        graphic.content = parser.textArgument(macros.readArgument(name), TexParser.HBOX);
        parser.appendNucleus(target, this.addGraphic(graphic));
    }

    private includeGraphics(target: TexTarget): void {
        // graphicx.dtx: \includegraphics[keys]{file}; width and height or totalheight give the size, keepaspectratio makes the
        // image as large as fits in both, scale scales it and angle turns it.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        macros.readStar();
        const keys: Map<string, string> = this.keys(macros.readOptional("includegraphics"));
        const image: TexNucleus = { kind: "image", source: this.argumentText("includegraphics") };
        const width: string | undefined = keys.get("width");
        const height: string | undefined = keys.get("height") ?? keys.get("totalheight");
        let nucleus: TexNucleus = image;
        if (width !== undefined && height !== undefined && keys.get("keepaspectratio") !== "true") {
            image.width = this.length(width);
            image.height = this.length(height);
        } else if (width !== undefined || height !== undefined) {
            const resize: TexGraphicBox = { content: [{ kind: "box", nucleus, size: parser.size() }], operation: width !== undefined && height !== undefined
                ? "fit" : "resize", angle: 0, origin: "lB", horizontal: 1, vertical: 1, totalHeight: true };
            if (width !== undefined) {
                resize.width = this.length(width);
            }
            if (height !== undefined) {
                resize.height = this.length(height);
            }
            nucleus = this.addGraphic(resize);
        }
        const scale: number = Number.parseFloat(keys.get("scale") ?? "1");
        if (Number.isFinite(scale) && scale !== 1) {
            nucleus = this.addGraphic({ content: [{ kind: "box", nucleus, size: parser.size() }], operation: "scale", angle: 0, origin: "lB", horizontal: scale,
                vertical: scale, totalHeight: false });
        }
        const angle: number = Number.parseFloat(keys.get("angle") ?? "0");
        if (Number.isFinite(angle) && angle !== 0) {
            nucleus = this.addGraphic({ content: [{ kind: "box", nucleus, size: parser.size() }], operation: "rotate", angle, origin: keys.get("origin") ?? "lB",
                horizontal: 1, vertical: 1, totalHeight: false });
        }
        parser.appendNucleus(target, nucleus);
    }

    private addGraphic(graphic: TexGraphicBox): TexNucleus {
        this.parser.graphics.push(graphic);
        return { kind: "graphic", index: this.parser.graphics.length - 1 };
    }

    private cancel(name: string, target: TexTarget): void {
        // cancel.sty: a stroke through the argument, rising, falling or both; \cancelto{value}{x} is a rising arrow with the
        // value, in math, at its tip.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const value: Array<TexToken> | undefined = name === "cancelto" ? macros.readArgument(name) : undefined;
        const argument: Array<TexToken> = macros.readArgument(name);
        const body: TexList = target.math !== undefined ? parser.mathArgument(argument)
            : [{ kind: "atom", texClass: "ord", nucleus: { kind: "text", items: parser.textArgument(argument, TexParser.HBOX) } }];
        const notation: string = name === "cancel" ? "updiagonalstrike" : (name === "bcancel" ? "downdiagonalstrike"
            : (name === "xcancel" ? "updiagonalstrike downdiagonalstrike" : "updiagonalarrow"));
        if (value === undefined) {
            parser.appendNucleus(target, { kind: "enclose", notation, body });
            return;
        }
        const atom: TexAtom = { kind: "atom", texClass: "ord", nucleus: { kind: "enclose", notation, body }, superscript: parser.mathArgument(value) };
        if (target.math !== undefined) {
            target.math.push(atom);
            return;
        }
        parser.appendNucleus(target, { kind: "list", list: [atom] });
    }

    private verb(target: TexTarget): void {
        // ltmiscen.dtx: \verb reads the text up to the next occurrence of its delimiter with every special character made other
        // and the end of the line active, which is an error; the text is in the typewriter font, and \verb* shows the spaces.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        parser.state.enterGroup(TexState.SEMI_SIMPLE_GROUP);
        for (const character of "\\{}$&#^_%~ ") {
            parser.state.define(parser.state.catcodes, character.charCodeAt(0), TexTokenizer.OTHER, false);
        }
        parser.state.define(parser.state.catcodes, 13, TexTokenizer.ACTIVE, false);
        const star: boolean = macros.readStar();
        const delimiter: TexToken | undefined = macros.getNext();
        let text: string = "";
        let ended: boolean = delimiter === undefined;
        while (!ended && delimiter !== undefined) {
            const next: TexToken | undefined = macros.getNext();
            if (next === undefined || (next.category === TexTokenizer.ACTIVE && next.text === "\r") || (next.category === CONTROL && next.text === "par")) {
                parser.problem("\\verb ended by end of line");
                ended = true;
            } else if (next.category === delimiter.category && next.text === delimiter.text) {
                ended = true;
            } else if (next.category === CONTROL) {
                text += macros.tokenText(next);
            } else {
                text += star && next.text === " " ? "\u{2423}" : next.text;
            }
        }
        parser.leaveGroup();
        const item: TexHItem = { kind: "chars", text, variant: "monospace", caps: false, size: parser.size() };
        const color: string | undefined = parser.color();
        if (color !== undefined) {
            item.color = color;
        }
        parser.appendNucleus(target, { kind: "text", items: [item] });
    }

    private mathCommand(name: string, token: TexToken, target: TexTarget): void {
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        switch (name) {
            case "boldmath":
            case "unboldmath":
                // ltfssini.dtx: \boldmath is \@nomath\boldmath\mathversion{bold} and \unboldmath \@nomath\unboldmath\mathversion{normal},
                // a warning in math and the change anyway.
                if (target.math !== undefined) {
                    parser.problem("Command \\" + name + " invalid in math mode");
                }
                this.mathVersion(name === "boldmath" ? "bold" : "normal", target);
                return;
            case "mathversion":
                this.mathVersion(this.argumentText(name), target);
                return;
            case "fontsize": {
                // ltfssbas.dtx: \fontsize{size}{skip} takes effect at the \selectfont that follows it.
                const size: number = this.points(macros.readArgument(name));
                const skip: number = this.points(macros.readArgument(name));
                this.setSize(size, skip);
                return;
            }
            case "tag":
            case "notag":
            case "nonumber":
            case "label":
            case "ref":
            case "pageref":
                this.numbering(name, target);
                return;
            case "DeclarePairedDelimiter": {
                // mathtools.dtx: \DeclarePairedDelimiter{\cs}{left}{right} defines \cs, \cs* and \cs[\big].
                const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
                const left: Array<TexToken> = macros.readArgument(name);
                const right: Array<TexToken> = macros.readArgument(name);
                if (command === undefined) {
                    parser.problem("Missing control sequence inserted");
                    return;
                }
                if (!this.definable(command)) {
                    parser.problem("Command " + macros.tokenText(command) + " already defined");
                    return;
                }
                this.delimiters.set(command.text, [left, right]);
                macros.defineToken(command, { type: "primitive", name: "@pdelim", code: 1 }, macros.isGlobal(false));
                return;
            }
            default:
                break;
        }
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            if (name === "dots") {
                // amsmath.dtx: \dots in text is \textellipsis.
                macros.backInput(parser.control("textellipsis"));
                return;
            }
            parser.insertDollar(token);
            return;
        }
        switch (name) {
            case "boldsymbol":
            case "bm":
            case "pmb": {
                // amsbsy.dtx: \boldsymbol sets its argument as a formula of its own in the bold math version, and \pmb overprints it in
                // the version in force; one math character keeps its class.
                parser.state.enterGroup(TexState.SIMPLE_GROUP);
                parser.state.define(parser.state.registers, "@bold", 1, false);
                if (name !== "pmb") {
                    parser.state.define(parser.state.registers, "@version", "bold", false);
                }
                const [body, version]: readonly [TexList, string] = parser.versionedArgument(macros.readArgument(name));
                parser.leaveGroup();
                const only: TexNode | undefined = body.length === 1 ? body[0] : undefined;
                const atom: TexAtom = only !== undefined && only.kind === "atom" ? only : { kind: "atom", texClass: "ord", nucleus: { kind: "list", list: body } };
                if (name !== "pmb") {
                    atom.version = version;
                }
                list.push(atom);
                return;
            }
            case "sqrtsign":
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "radical", body: parser.mathField() } });
                return;
            case "@root": {
                const index: TexList = parser.mathArgument(macros.readArgument(name));
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "radical", body: parser.mathField(), index } });
                return;
            }
            case "overset":
            case "underset": {
                // amsmath.dtx: the base as an operator with the script as its limit, a relation or binary operation if the base is one.
                const script: TexList = parser.mathArgument(macros.readArgument(name));
                const base: TexList = parser.mathArgument(macros.readArgument(name));
                const only: TexNode | undefined = base.length === 1 ? base[0] : undefined;
                const texClass: TexClass = only !== undefined && only.kind === "atom" && (only.texClass === "rel" || only.texClass === "bin") ? only.texClass : "ord";
                const operator: TexAtom = { kind: "atom", texClass: "op", limits: TexParser.LIMITS, nucleus: { kind: "list", list: base } };
                if (name === "overset") {
                    operator.superscript = script;
                } else {
                    operator.subscript = script;
                }
                list.push({ kind: "atom", texClass, nucleus: { kind: "list", list: [operator] } });
                return;
            }
            case "not":
                this.not(list);
                return;
            case "dots":
            case "cdots":
            case "dotso":
            case "dotsc":
                this.dots(name);
                return;
            case "sideset": {
                // amsmath.dtx: \sideset{pre}{post}\op puts the scripts of the first argument before the operator and those of the
                // second after it, so that its limits stay above and below.
                const before: TexList = parser.mathArgument([...this.group([]), ...macros.readArgument(name)]);
                const after: TexList = parser.mathArgument([...this.group([]), ...macros.readArgument(name)]);
                const base: TexList = parser.mathField();
                list.push({ kind: "atom", texClass: "op", nucleus: { kind: "multiscripts", base, post: this.scripts(after), pre: this.scripts(before) } });
                return;
            }
            case "prescript": {
                // mathtools.dtx: \prescript{sup}{sub}{base}.
                const superscript: TexList = parser.mathArgument(macros.readArgument(name));
                const subscript: TexList = parser.mathArgument(macros.readArgument(name));
                const base: TexList = parser.mathArgument(macros.readArgument(name));
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "multiscripts", base, post: [],
                    pre: [[subscript.length === 0 ? undefined : subscript, superscript.length === 0 ? undefined : superscript]] } });
                return;
            }
            default:
                this.pairedDelimiter(token);
                return;
        }
    }

    private mathVersion(version: string, target: TexTarget): void {
        // ltfssbas.dtx, \mathversion: \@nomath first, then an error for a version that \DeclareMathVersion did not declare.
        const parser: TexParser = this.parser;
        if (target.math !== undefined) {
            parser.problem("Command \\mathversion invalid in math mode");
        }
        if (!parser.versions.has(version)) {
            parser.problem("Math version `" + version + "' is not defined");
            return;
        }
        parser.state.define(parser.state.registers, "@version", version, false);
        parser.state.define(parser.state.registers, "@bold", version === "bold" ? 1 : 0, false);
    }

    private scripts(list: TexList): ReadonlyArray<readonly [TexList | undefined, TexList | undefined]> {
        const result: Array<readonly [TexList | undefined, TexList | undefined]> = [];
        for (const node of list) {
            if (node.kind === "atom" && (node.subscript !== undefined || node.superscript !== undefined)) {
                result.push([node.subscript, node.superscript]);
            }
        }
        return result;
    }

    private pairedDelimiter(token: TexToken): void {
        // mathtools.dtx: \cs{x} is the delimiters as opening and closing atoms around x, \cs*{x} the delimiters with \left and
        // \right, and \cs[\big]{x} the delimiters at that size.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const pair: readonly [ReadonlyArray<TexToken>, ReadonlyArray<TexToken>] | undefined = this.delimiters.get(token.text);
        if (pair === undefined) {
            return;
        }
        const star: boolean = macros.readStar();
        const size: Array<TexToken> | undefined = star ? undefined : macros.readOptional(token.text);
        const argument: Array<TexToken> = macros.readArgument(token.text);
        const [left, right]: readonly [ReadonlyArray<TexToken>, ReadonlyArray<TexToken>] = pair;
        if (star) {
            macros.backList([parser.control("left"), ...left, ...argument, parser.control("right"), ...right]);
            return;
        }
        const sizeToken: TexToken | undefined = size === undefined ? undefined : this.controlToken(size);
        if (sizeToken !== undefined) {
            macros.backList([parser.control(sizeToken.text + "l"), ...left, ...argument, parser.control(sizeToken.text + "r"), ...right]);
            return;
        }
        macros.backList([parser.control("mathopen"), ...this.group(left), ...argument, parser.control("mathclose"), ...this.group(right)]);
    }

    private not(list: TexList): void {
        // fontmath.ltx: \not is a relation of no width that strikes through the next symbol; unicode-math gives the negated
        // character of a relation that has one.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const next: TexToken | undefined = macros.getNext();
        if (next !== undefined && next.category === CONTROL) {
            const negated: TexSymbol | undefined = parser.symbols.negation(next.text);
            if (negated !== undefined) {
                parser.symbol(list, 3, 0, negated.codepoint);
                return;
            }
        }
        if (next !== undefined) {
            macros.backInput(next);
        }
        const field: TexList = parser.mathField();
        const only: TexNode | undefined = field.length === 1 ? field[0] : undefined;
        if (only !== undefined && only.kind === "atom" && only.nucleus.kind === "char" && only.superscript === undefined && only.subscript === undefined) {
            list.push({ ...only, texClass: "rel", nucleus: { ...only.nucleus, text: (only.nucleus.text + "\u{338}").normalize("NFC") } });
            return;
        }
        parser.symbol(list, 3, 0, 0x338);
        list.push(...field);
    }

    private dots(name: string): void {
        // amsmath.dtx: \dots looks at the next token: \dotsc before a comma, \dotsb before a binary operation or a relation,
        // \dotsi before an integral, \dotso otherwise; a thin space follows the dots before a closing delimiter or the end of
        // the formula, and also before punctuation for all but \dotsc.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const next: TexToken | undefined = macros.getNext();
        if (next !== undefined) {
            macros.backInput(next);
        }
        const kind: string = name === "dots" ? this.dotsKind(next) : (name === "cdots" ? "b" : (name === "dotsc" ? "c" : "o"));
        if (kind === "i") {
            macros.backInput(parser.control("dotsi"));
            return;
        }
        const punctuation: boolean = next !== undefined && next.category !== CONTROL && (next.text === "," || next.text === ";" || next.text === ".");
        const space: boolean = this.closing(next) || (kind !== "c" && punctuation);
        const tokens: Array<TexToken> = [parser.control(kind === "b" ? "@cdots" : "@ldots")];
        if (space) {
            tokens.push(parser.control(","));
        }
        macros.backList(tokens);
    }

    private dotsKind(next: TexToken | undefined): string {
        if (next === undefined) {
            return "o";
        }
        if (next.category !== CONTROL && next.category !== TexTokenizer.ACTIVE) {
            if (next.text === ",") {
                return "c";
            }
            return BINARY_CHARACTERS.includes(next.text) ? "b" : "o";
        }
        if (next.text === "not") {
            return "b";
        }
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(next);
        if (meaning === undefined) {
            return "o";
        }
        if (meaning.type === "symbol") {
            if (meaning.texClass === 1) {
                const codepoint: number = meaning.codepoint;
                return (codepoint >= 0x222B && codepoint <= 0x2233) || (codepoint >= 0x2A0B && codepoint <= 0x2A1C) ? "i" : "b";
            }
            return meaning.texClass === 2 || meaning.texClass === 3 ? "b" : "o";
        }
        if (meaning.type === "mathchardef") {
            const texClass: number = meaning.value >= 0x10000000 ? Math.floor((meaning.value - 0x10000000) / 0x2000000) & 7 : (meaning.value >> 12) & 7;
            return texClass === 2 || texClass === 3 ? "b" : "o";
        }
        if (meaning.type === "macro" && meaning.body.length > 0) {
            const first: TexToken = meaning.body[0];
            if (first.category === CONTROL && (first.text === "mathbin" || first.text === "mathrel")) {
                return "b";
            }
        }
        if (meaning.type === "primitive" && (EXTENSIBLE.has(meaning.name) || meaning.name === "mathbin" || meaning.name === "mathrel")) {
            return "b";
        }
        return "o";
    }

    private closing(next: TexToken | undefined): boolean {
        if (next === undefined || next.category === TexTokenizer.MATH_SHIFT || next.category === TexTokenizer.RIGHT_BRACE) {
            return true;
        }
        if (next.category !== CONTROL) {
            return next.text === ")" || next.text === "]";
        }
        return RIGHT_DELIMITERS.has(next.text);
    }

    private numbering(name: string, target: TexTarget): void {
        // amsmath.dtx: \tag{text} and \tag*{text} replace the number of a line or a display, \notag and \nonumber take it away;
        // ltxref.dtx: \label keeps the current label, \ref and \pageref give it back, and bold ?? while it is not known.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        switch (name) {
            case "tag": {
                const star: boolean = macros.readStar();
                const argument: Array<TexToken> = macros.readArgument(name);
                if (parser.numbering === undefined) {
                    parser.problem("\\tag not allowed here");
                    return;
                }
                if (parser.numbering.tag !== undefined) {
                    parser.problem("Multiple \\tag");
                    return;
                }
                const text: Array<TexToken> = star ? argument : [this.other("("), ...argument, this.other(")")];
                parser.numbering.tag = parser.textArgument(text, TexParser.HBOX);
                parser.numbering.tagTokens = argument;
                return;
            }
            case "notag":
            case "nonumber":
                if (parser.numbering !== undefined) {
                    parser.numbering.suppressed = true;
                }
                return;
            case "label": {
                const key: string = this.argumentText(name);
                if (parser.labels.has(key) || (parser.numbering?.labels.includes(key) ?? false)) {
                    parser.problem("Label `" + key + "' multiply defined");
                }
                if (parser.numbering !== undefined) {
                    parser.numbering.labels.push(key);
                } else {
                    parser.labels.set(key, parser.currentLabel());
                }
                return;
            }
            default: {
                const key: string = this.argumentText(name);
                const known: ReadonlyArray<TexToken> | undefined = parser.labels.get(key) ?? parser.known.get(key);
                if (known === undefined) {
                    parser.unresolved = true;
                    parser.problem("Reference `" + key + "' on page 1 undefined");
                    const marks: Array<TexToken> = this.group([parser.control("bfseries"), this.other("?"), this.other("?")]);
                    macros.backList(target.math === undefined ? marks : [parser.control("text"), ...marks]);
                    return;
                }
                macros.backList(name === "pageref" ? macros.stringTokens("1") : known);
                return;
            }
        }
    }
}
