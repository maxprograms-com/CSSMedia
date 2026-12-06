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
import type { TexAtom, TexCell, TexHItem, TexHList, TexList, TexMeaning, TexNode, TexNucleus, TexRow, TexTable, TexToken } from "./TexNodes.js";
import type { TexNumbering, TexTarget } from "./TexParser.js";
import { TexParser } from "./TexParser.js";
import { TexState } from "./TexState.js";
import { TexTokenizer } from "./TexTokenizer.js";

interface TexColumn {
    align: string;
    width?: number;
    before: ReadonlyArray<TexToken>;
    after: ReadonlyArray<TexToken>;
    material?: ReadonlyArray<TexToken>;
    paddingStart: number;
    paddingEnd: number;
    borderStart?: string;
    borderEnd?: string;
}

interface TexPreamble {
    columns: Array<TexColumn>;
    logical: Array<number>;
}

interface TexSpecification {
    columns: Array<TexColumn>;
    logical: Array<number>;
    before: Array<TexToken>;
    rules: number;
    material?: ReadonlyArray<TexToken>;
    suppress: boolean;
    last?: TexColumn;
}

interface TexContext {
    terminator?: string;
    halign: boolean;
    math: boolean;
    style: number;
    display: boolean;
    layout: string;
    columns: Array<TexColumn>;
    logical: Array<number>;
    periodic: number;
    limit: number;
    generator: string;
    pairGap: number;
    ownNumbers: boolean;
    numbered: boolean;
    perRow: boolean;
    rowGap: number;
    strut?: readonly [number, number];
    emptyOrd: boolean;
    vertical: string;
    amsBreak: boolean;
    vbox: boolean;
    width?: number;
}

interface TexCellResult {
    cell: TexCell;
    reason: string;
}

const CONTROL: number = TexTokenizer.CONTROL;
const ENVIRONMENTS: ReadonlyArray<string> = ["array", "tabular", "tabular*", "subarray", "smallmatrix", "aligned", "alignedat", "gathered", "split", "align",
    "align*", "flalign", "flalign*", "alignat", "alignat*", "gather", "gather*", "multline", "multline*", "eqnarray", "eqnarray*", "equation", "equation*", "CD"];
const COMMANDS: ReadonlyArray<string> = ["hline", "cline", "multicolumn", "intertext", "shortintertext", "shoveleft", "shoveright", "newcolumntype", "@cd",
    "@cdput"];
const DISPLAYS: ReadonlySet<string> = new Set<string>(["align", "align*", "flalign", "flalign*", "alignat", "alignat*", "gather", "gather*", "multline",
    "multline*", "eqnarray", "eqnarray*"]);
const OVERFLOW: string = "Extra alignment tab has been changed to \\cr";
const BIG_SIZE: number = 1.5;

export class TexAlignment {

    private readonly parser: TexParser;
    private readonly columnTypes: Map<string, readonly [number, ReadonlyArray<TexToken>]> = new Map<string, readonly [number, ReadonlyArray<TexToken>]>();
    private readonly pending: Array<TexNode> = [];
    private shove: string | undefined;

    constructor(parser: TexParser) {
        this.parser = parser;
    }

    names(): ReadonlyArray<string> {
        const names: Array<string> = [...COMMANDS];
        for (const name of ENVIRONMENTS) {
            names.push(name, "end" + name);
        }
        return names;
    }

    handles(name: string): boolean {
        return ENVIRONMENTS.includes(name) || COMMANDS.includes(name) || (name.startsWith("end") && ENVIRONMENTS.includes(name.substring(3)));
    }

    run(name: string, token: TexToken, target: TexTarget): string | undefined {
        const parser: TexParser = this.parser;
        switch (name) {
            case "hline":
            case "cline":
                // ltxtabular: \hline and \cline are \noalign material, which is only allowed at the start of a row.
                parser.problem("Misplaced \\noalign");
                if (name === "cline") {
                    parser.macros.readArgument(name);
                }
                return undefined;
            case "multicolumn":
                parser.problem("Misplaced \\omit");
                parser.macros.readArgument(name);
                parser.macros.readArgument(name);
                return undefined;
            case "intertext":
            case "shortintertext":
                parser.problem("Invalid use of \\" + name);
                parser.macros.readArgument(name);
                return undefined;
            case "shoveleft":
            case "shoveright":
                // amsmath: the line of multline that holds the command is set flush left or right.
                this.shove = name === "shoveleft" ? "left" : "right";
                parser.macros.backList(parser.macros.readArgument(name));
                return undefined;
            case "newcolumntype":
                this.newColumnType();
                return undefined;
            case "@cd":
                return this.cdArrow(target);
            case "@cdput":
                if (target.math !== undefined) {
                    target.math.push(...this.pending.splice(0, this.pending.length));
                }
                return undefined;
            default:
                break;
        }
        if (name.startsWith("end") && !ENVIRONMENTS.includes(name)) {
            // An end met outside its environment does nothing; \@checkend reports the mismatch.
            return undefined;
        }
        return this.environment(name, token, target);
    }

    private environment(name: string, token: TexToken, target: TexTarget): string | undefined {
        const parser: TexParser = this.parser;
        if ((name === "equation" || name === "equation*" || DISPLAYS.has(name) || name.startsWith("tabular")) && parser.beginParagraph(token, target)) {
            return undefined;
        }
        if (name === "equation" || name === "equation*") {
            if (target.text === undefined) {
                parser.problem("Bad math environment delimiter");
                return undefined;
            }
            parser.displayMath(target.text, "end" + name, name === "equation");
            parser.ignoreAfterEnd = true;
            return undefined;
        }
        if (DISPLAYS.has(name)) {
            if (target.text === undefined) {
                // amsmath: a display alignment inside a formula is set as the inner environment of the same kind.
                parser.problem("Erroneous nesting of equation structures;\ntrying to recover with `" + (name.startsWith("gather") ? "gathered" : "aligned") + "'");
                this.inner(name.startsWith("gather") ? "gathered" : "aligned", target.math as TexList, "end" + name);
                return undefined;
            }
            this.display(name, target.text);
            return undefined;
        }
        if (name === "tabular" || name === "tabular*") {
            const table: TexTable = this.tabular(name);
            parser.appendNucleus(target, table);
            return undefined;
        }
        if (target.math === undefined) {
            parser.insertDollar(token);
            return undefined;
        }
        this.inner(name, target.math, "end" + name);
        return undefined;
    }

    private inner(name: string, list: TexList, terminator: string): void {
        const parser: TexParser = this.parser;
        const colsep: number = parser.rem(parser.state.integer("arraycolsep"));
        const context: TexContext = this.context(terminator, true, 1, "array");
        switch (name) {
            case "array": {
                context.vertical = this.position();
                const preamble: TexPreamble = this.preamble(parser.macros.readArgument(name), colsep);
                context.columns = preamble.columns;
                context.logical = preamble.logical;
                context.strut = this.arrayStrut();
                break;
            }
            case "subarray": {
                // amsmath: one column in script style, flush left or centered, its rows set close.
                const align: string = parser.expandText(parser.macros.readArgument(name)).trim();
                context.style = 2;
                context.columns = [this.column(align === "l" ? "left" : "center", 0)];
                context.logical = [0];
                context.limit = 1;
                context.layout = "subarray";
                break;
            }
            case "smallmatrix": {
                // amsmath: centered columns in script style with \thickspace between them.
                context.style = 2;
                context.generator = "center";
                context.limit = Number.POSITIVE_INFINITY;
                context.pairGap = parser.mu(parser.state.glue("thickmuskip").width) * 0.7 * parser.size() / 10;
                context.rowGap = 0.15 * parser.size() / 10;
                context.layout = "smallmatrix";
                break;
            }
            case "aligned":
            case "alignedat":
            case "split": {
                // amsmath: pairs of columns, right then left, in display style; aligned puts \minalignsep between pairs, alignedat
                // nothing, and split has one pair and only belongs in a display.
                if (name === "split" && !(parser.macros.mode === 3 && !parser.macros.inner)) {
                    parser.problem("\\begin{split} won't work here");
                }
                context.vertical = name === "split" ? "center" : this.position();
                context.style = 0;
                context.strut = this.strutBox();
                context.generator = "align";
                context.emptyOrd = true;
                context.amsBreak = true;
                context.rowGap = parser.rem(parser.state.integer("jot"));
                if (name === "alignedat") {
                    context.limit = 2 * parser.integer(parser.macros.readArgument(name));
                } else if (name === "split") {
                    context.limit = 2;
                } else {
                    context.pairGap = 1;
                }
                context.layout = "aligned";
                break;
            }
            case "gathered":
                context.vertical = this.position();
                context.style = 0;
                context.strut = this.strutBox();
                context.generator = "center";
                context.limit = 1;
                context.amsBreak = true;
                context.rowGap = parser.rem(parser.state.integer("jot"));
                context.layout = "gathered";
                break;
            case "CD":
                this.cd(list, terminator);
                return;
            default:
                break;
        }
        // amsmath.dtx: smallmatrix is \null\,\vcenter{...}\, where \null is an empty \hbox and \, a \thinmuskip.
        const small: boolean = context.layout === "smallmatrix";
        const thin: number = small ? parser.mu(parser.state.glue("thinmuskip").width) : 0;
        if (small) {
            list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "text", items: [] } }, { kind: "space", width: thin, unit: "em", fill: false });
        }
        const table: TexTable = this.build(context);
        list.push({ kind: "atom", texClass: "ord", nucleus: table });
        if (small) {
            list.push({ kind: "space", width: thin, unit: "em", fill: false });
        }
    }

    private context(terminator: string | undefined, math: boolean, style: number, layout: string): TexContext {
        const context: TexContext = { halign: false, math, style, display: false, layout, columns: [], logical: [], periodic: -1, limit: Number.POSITIVE_INFINITY,
            generator: "", pairGap: 0, ownNumbers: false, numbered: false, perRow: true, rowGap: 0, emptyOrd: false, vertical: "center", amsBreak: false,
            vbox: false };
        if (terminator !== undefined) {
            context.terminator = terminator;
        }
        return context;
    }

    private column(align: string, padding: number): TexColumn {
        return { align, before: [], after: [], paddingStart: padding, paddingEnd: padding };
    }

    private position(): string {
        // LaTeX and amsmath: [t] and [b] align the first or last row with the surrounding baseline.
        const option: Array<TexToken> | undefined = this.parser.macros.readOptional("array");
        const text: string = option === undefined ? "" : this.parser.expandText(option).trim();
        return text === "t" ? "top" : (text === "b" ? "bottom" : "center");
    }

    private strutBox(): readonly [number, number] {
        // amsmath puts \strut@, the \strutbox of 0.7 and 0.3 \baselineskip, in every cell of its alignments; the rows of eqnarray
        // are a \baselineskip apart, which the same strut gives a table.
        const baseline: number = this.parser.rem(this.parser.state.glue("baselineskip").width);
        return [0.7 * baseline, 0.3 * baseline];
    }

    private arrayStrut(): readonly [number, number] {
        // ltxtabular: the strut of each row is 0.7 and 0.3 of \baselineskip times \arraystretch.
        const parser: TexParser = this.parser;
        const stretch: number = Number.parseFloat(parser.expandText([parser.control("arraystretch")]));
        const factor: number = Number.isFinite(stretch) ? stretch : 1;
        const baseline: number = parser.rem(parser.state.glue("baselineskip").width) * factor;
        return [0.7 * baseline, 0.3 * baseline];
    }

    private tabular(name: string): TexTable {
        const parser: TexParser = this.parser;
        let width: number | undefined;
        if (name === "tabular*") {
            width = parser.rem(parser.dimension(parser.macros.readArgument(name)));
        }
        const context: TexContext = this.context("end" + name, false, -1, "tabular");
        context.vertical = this.position();
        const preamble: TexPreamble = this.preamble(parser.macros.readArgument(name), parser.rem(parser.state.integer("tabcolsep")));
        context.columns = preamble.columns;
        context.logical = preamble.logical;
        context.strut = this.arrayStrut();
        if (width !== undefined) {
            context.width = width;
        }
        const saved: readonly [number, boolean] = parser.setMode(2, true);
        const table: TexTable = this.build(context);
        parser.restoreMode(saved);
        return table;
    }

    private display(name: string, items: TexHList): void {
        // amsmath's display environments: the alignment is a display of its own, numbered line by line unless starred.
        const parser: TexParser = this.parser;
        parser.endLines(items);
        const base: string = name.endsWith("*") ? name.substring(0, name.length - 1) : name;
        const context: TexContext = this.context("end" + name, true, 0, base);
        context.display = true;
        context.ownNumbers = true;
        context.numbered = !name.endsWith("*");
        context.amsBreak = true;
        context.rowGap = parser.rem(parser.state.integer("jot"));
        context.strut = this.strutBox();
        switch (base) {
            case "align":
            case "flalign":
                context.generator = "align";
                context.emptyOrd = true;
                break;
            case "alignat":
                context.generator = "align";
                context.emptyOrd = true;
                context.limit = 2 * parser.integer(parser.macros.readArgument(name));
                break;
            case "gather":
                context.generator = "center";
                context.limit = 1;
                break;
            case "multline":
                context.generator = "center";
                context.limit = 1;
                context.perRow = false;
                break;
            default: {
                // ltmath.dtx: eqnarray is three columns, right in display style, centered in text style with 2\arraycolsep on each
                // side, left in display style.
                const colsep: number = 2 * parser.rem(parser.state.integer("arraycolsep"));
                const middle: TexColumn = this.column("center", 0);
                middle.paddingStart = colsep;
                middle.paddingEnd = colsep;
                middle.before = [parser.control("textstyle")];
                context.columns = [this.column("right", 0), middle, this.column("left", 0)];
                context.logical = [0, 1, 2];
                context.limit = 3;
                context.amsBreak = false;
                context.layout = "eqnarray";
                break;
            }
        }
        const saved: readonly [number, boolean] = parser.setMode(3, false);
        const table: TexTable = this.build(context);
        parser.restoreMode(saved);
        if (base === "multline") {
            this.multline(table);
        }
        items.push({ kind: "math", formula: parser.formula([{ kind: "atom", texClass: "ord", nucleus: table }], true), size: parser.size() });
        parser.macros.mode = 2;
        parser.resetLigature();
        parser.ignoreAfterEnd = true;
    }

    private multline(table: TexTable): void {
        // amsmath: the first line flush left and the last flush right, each \multlinegap from its margin, the others centered;
        // the one number goes with the last line, or the first with leqno.
        const gap: number = this.parser.rem(this.parser.state.integer("multlinegap"));
        const rows: Array<TexRow> = table.rows.filter((row: TexRow) => row.intertext === undefined);
        for (let index: number = 0; index < rows.length; index++) {
            const cell: TexCell | undefined = rows[index].cells[0];
            if (cell === undefined || cell.align !== "center" || (cell.paddingStart !== 0 || cell.paddingEnd !== 0)) {
                continue;
            }
            if (rows.length > 1 && index === 0) {
                cell.align = "left";
                cell.paddingStart = gap;
            } else if (rows.length > 1 && index === rows.length - 1) {
                cell.align = "right";
                cell.paddingEnd = gap;
            }
        }
        const tagged: TexRow | undefined = table.rows.find((row: TexRow) => row.tag !== undefined);
        if (tagged !== undefined && rows.length > 0) {
            const tag: TexHList = tagged.tag as TexHList;
            delete tagged.tag;
            (this.parser.leqno ? rows[0] : rows[rows.length - 1]).tag = tag;
        }
    }

    private preamble(tokens: ReadonlyArray<TexToken>, colsep: number): TexPreamble {
        // ltxtabular and array.sty: l c r, p m b with a width, | rules, @ and ! material between columns, > and < declarations,
        // *{n}{spec} repetition, and the types of \newcolumntype.
        const parser: TexParser = this.parser;
        const queue: Array<TexToken> = [...tokens];
        const builder: TexSpecification = { columns: [], logical: [], before: [], rules: 0, suppress: false };
        while (queue.length > 0) {
            const token: TexToken = queue.shift() as TexToken;
            if (token.category === TexTokenizer.SPACER) {
                continue;
            }
            if (token.category === CONTROL) {
                const meaning: TexMeaning | undefined = parser.macros.meaning(token);
                if (meaning !== undefined && meaning.type === "macro") {
                    queue.unshift(...parser.macros.expandedTokens([token]));
                    continue;
                }
            }
            const letter: string = token.category === CONTROL ? "" : token.text;
            const custom: readonly [number, ReadonlyArray<TexToken>] | undefined = letter === "" ? undefined : this.columnTypes.get(letter);
            if (custom !== undefined) {
                const values: Array<Array<TexToken>> = [];
                for (let index: number = 0; index < custom[0]; index++) {
                    values.push(this.queueArgument(queue));
                }
                queue.unshift(...custom[1].flatMap((item: TexToken): ReadonlyArray<TexToken> => item.category === TexTokenizer.OUT_PARAMETER
                    ? values[item.text.charCodeAt(0) - 0x31] ?? [] : [item]));
                continue;
            }
            switch (letter) {
                case "l":
                case "c":
                case "r":
                    this.place(builder, this.column(letter === "l" ? "left" : (letter === "r" ? "right" : "center"), colsep));
                    break;
                case "p":
                case "m":
                case "b": {
                    const column: TexColumn = this.column("left", colsep);
                    column.width = parser.rem(parser.dimension(this.queueArgument(queue)));
                    this.place(builder, column);
                    break;
                }
                case "|":
                    builder.rules++;
                    break;
                case "@":
                case "!":
                    this.closeRules(builder);
                    builder.material = this.queueArgument(queue);
                    builder.suppress = letter === "@";
                    break;
                case ">":
                    builder.before = [...builder.before, ...this.queueArgument(queue)];
                    break;
                case "<": {
                    const after: Array<TexToken> = this.queueArgument(queue);
                    if (builder.last !== undefined) {
                        builder.last.after = [...builder.last.after, ...after];
                    }
                    break;
                }
                case "*": {
                    const count: number = parser.integer(this.queueArgument(queue));
                    const body: Array<TexToken> = this.queueArgument(queue);
                    const repeated: Array<TexToken> = [];
                    for (let index: number = 0; index < count; index++) {
                        repeated.push(...body);
                    }
                    queue.unshift(...repeated);
                    break;
                }
                default:
                    parser.problem("Illegal character in array arg");
                    break;
            }
        }
        this.closeRules(builder);
        this.closeMaterial(builder);
        if (builder.logical.length === 0) {
            parser.problem("Illegal character in array arg");
            builder.logical.push(builder.columns.length);
            builder.columns.push(this.column("center", colsep));
        }
        return { columns: builder.columns, logical: builder.logical };
    }

    private place(builder: TexSpecification, column: TexColumn): void {
        // The material before a column becomes a column of its own; @ takes away the padding on both sides of it.
        if (builder.material !== undefined && builder.suppress) {
            column.paddingStart = 0;
        }
        this.closeMaterial(builder);
        if (builder.rules > 0) {
            if (builder.last === undefined) {
                column.borderStart = this.rule(builder.rules);
            } else {
                builder.last.borderEnd = this.rule(builder.rules);
            }
            builder.rules = 0;
        }
        column.before = builder.before;
        builder.before = [];
        builder.logical.push(builder.columns.length);
        builder.columns.push(column);
        builder.last = column;
    }

    private closeRules(builder: TexSpecification): void {
        if (builder.rules > 0 && builder.last !== undefined) {
            builder.last.borderEnd = this.rule(builder.rules);
            builder.rules = 0;
        }
    }

    private closeMaterial(builder: TexSpecification): void {
        const material: ReadonlyArray<TexToken> | undefined = builder.material;
        if (material === undefined) {
            return;
        }
        if (material.length > 0) {
            builder.columns.push({ align: "center", before: [], after: [], material, paddingStart: 0, paddingEnd: 0 });
        }
        if (builder.suppress && builder.last !== undefined) {
            builder.last.paddingEnd = 0;
        }
        delete builder.material;
        builder.suppress = false;
    }

    private queueArgument(queue: Array<TexToken>): Array<TexToken> {
        // An argument in a list of tokens: a group without its braces, or one token, spaces before it skipped.
        while (queue.length > 0 && queue[0].category === TexTokenizer.SPACER) {
            queue.shift();
        }
        const first: TexToken | undefined = queue.shift();
        if (first === undefined) {
            return [];
        }
        if (first.category !== TexTokenizer.LEFT_BRACE) {
            return [first];
        }
        const result: Array<TexToken> = [];
        let depth: number = 1;
        while (queue.length > 0) {
            const token: TexToken = queue.shift() as TexToken;
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                return result;
            }
            result.push(token);
        }
        return result;
    }

    private rule(count: number): string {
        // ltxtabular: a rule is \arrayrulewidth wide; || is two rules \doublerulesep apart.
        const parser: TexParser = this.parser;
        const width: number = parser.rem(parser.state.integer("arrayrulewidth"));
        if (count === 1) {
            return width + "rem solid";
        }
        return (count * width + (count - 1) * parser.rem(parser.state.integer("doublerulesep"))) + "rem double";
    }

    private newColumnType(): void {
        // array.sty: \newcolumntype{X}[n]{spec}.
        const macros: TexMacros = this.parser.macros;
        const name: string = this.parser.expandText(macros.readArgument("newcolumntype")).trim();
        const count: Array<TexToken> | undefined = macros.readOptional("newcolumntype");
        const parameters: number = count === undefined ? 0 : this.parser.integer(count);
        const body: ReadonlyArray<TexToken> = macros.scanToks("newcolumntype", true, false, parameters)[1];
        if (name.length !== 1) {
            this.parser.problem("Illegal character in array arg");
            return;
        }
        this.columnTypes.set(name, [parameters, body]);
    }

    private columnAt(context: TexContext, index: number): TexColumn | undefined {
        if (index < context.logical.length) {
            return context.columns[context.logical[index]];
        }
        if (index >= context.limit) {
            return undefined;
        }
        let column: TexColumn;
        if (context.generator === "align") {
            column = this.column(index % 2 === 0 ? "right" : "left", 0);
            if (index > 0 && index % 2 === 0) {
                column.paddingStart = context.pairGap;
            }
        } else if (context.generator === "center") {
            column = this.column("center", 0);
            if (index > 0) {
                column.paddingStart = context.pairGap;
            }
        } else if (context.periodic >= 0 && context.periodic < context.logical.length) {
            const period: number = context.logical.length - context.periodic;
            const source: TexColumn = context.columns[context.logical[context.periodic + (index - context.periodic) % period]];
            column = { ...source };
        } else {
            return undefined;
        }
        while (context.logical.length < index) {
            context.logical.push(context.columns.length);
            context.columns.push(this.column("center", 0));
        }
        context.logical.push(context.columns.length);
        context.columns.push(column);
        return column;
    }

    private build(context: TexContext): TexTable {
        // tex.web §768 to §812: the alignment, row by row and cell by cell; LaTeX's environments end at their \end.
        const parser: TexParser = this.parser;
        const table: TexTable = { kind: "table", rows: [], columns: 0, layout: context.layout, display: context.display, vertical: context.vertical, pairs: 0 };
        if (context.strut !== undefined) {
            table.strut = context.strut;
        }
        if (context.width !== undefined) {
            table.width = context.width;
        }
        parser.state.enterGroup(TexState.ALIGN_GROUP);
        if (context.terminator !== undefined) {
            parser.pushTerminator(context.terminator, TexState.ALIGN_GROUP);
        }
        const outer: TexNumbering | undefined = parser.numbering;
        const shared: TexNumbering = { suppressed: false, labels: [] };
        let clines: Array<readonly [number, number]> = [];
        let finished: boolean = false;
        while (!finished) {
            const row: TexRow = { cells: [], depth: 0, gap: context.rowGap };
            let lines: number = 0;
            let ended: boolean = false;
            for (;;) {
                const token: TexToken | undefined = parser.macros.nonBlank();
                if (token === undefined) {
                    ended = true;
                    break;
                }
                const name: string | undefined = parser.macros.primitiveName(token);
                if (name === "hline") {
                    lines++;
                    continue;
                }
                if (name === "cline") {
                    clines.push(this.clineRange());
                    continue;
                }
                if (name === "noalign") {
                    const items: TexHList = parser.textGroup(TexParser.VBOX);
                    if (items.some((item: TexHItem) => item.kind !== "par" && item.kind !== "hspace")) {
                        table.rows.push({ cells: [], depth: 0, gap: 0, intertext: items });
                    }
                    continue;
                }
                if ((name === "intertext" || name === "shortintertext") && context.display) {
                    // amsmath: \intertext sets a paragraph between two lines of the alignment.
                    const saved: readonly [number, boolean] = parser.setMode(1, true);
                    const items: TexHList = parser.textArgument(parser.macros.readArgument(name), TexParser.VBOX);
                    parser.restoreMode(saved);
                    table.rows.push({ cells: [], depth: 0, gap: 0, intertext: items });
                    continue;
                }
                if (name === "crcr") {
                    continue;
                }
                if (context.terminator !== undefined && name === context.terminator) {
                    ended = true;
                    break;
                }
                if (token.category === TexTokenizer.RIGHT_BRACE || this.isRightBrace(token)) {
                    // tex.web §785, align_peek: a right brace where a row would start ends the alignment, whatever opened it.
                    ended = true;
                    break;
                }
                parser.macros.backInput(token);
                break;
            }
            if (ended) {
                const previous: TexRow | undefined = this.lastCellRow(table);
                if (previous !== undefined) {
                    this.bottomLines(previous, lines, clines);
                }
                break;
            }
            if (context.ownNumbers) {
                parser.numbering = context.perRow ? { suppressed: false, labels: [] } : shared;
            }
            this.shove = undefined;
            const reason: string = this.row(context, row);
            finished = reason !== "row";
            if (this.shove !== undefined && row.cells.length > 0) {
                row.cells[0].align = this.shove;
                this.shove = undefined;
            }
            this.topLines(row, lines, clines);
            clines = [];
            if (context.ownNumbers && context.perRow) {
                const tag: TexHList | undefined = parser.finishNumber(parser.numbering as TexNumbering, context.numbered);
                if (tag !== undefined) {
                    row.tag = tag;
                }
            }
            table.rows.push(row);
        }
        if (context.ownNumbers && !context.perRow) {
            const tag: TexHList | undefined = parser.finishNumber(shared, context.numbered);
            const last: TexRow | undefined = this.lastCellRow(table);
            if (tag !== undefined && last !== undefined) {
                last.tag = tag;
            }
        }
        parser.numbering = outer;
        if (context.terminator !== undefined) {
            parser.popTerminator();
        }
        parser.leaveGroup();
        for (const row of table.rows) {
            let count: number = 0;
            for (const cell of row.cells) {
                count += cell.span;
            }
            table.columns = Math.max(table.columns, count);
        }
        table.pairs = Math.ceil(table.columns / 2);
        return table;
    }

    private lastCellRow(table: TexTable): TexRow | undefined {
        for (let index: number = table.rows.length - 1; index >= 0; index--) {
            if (table.rows[index].intertext === undefined) {
                return table.rows[index];
            }
        }
        return undefined;
    }

    private isRightBrace(token: TexToken): boolean {
        const meaning: TexMeaning | undefined = token.category === CONTROL ? this.parser.macros.meaning(token) : undefined;
        return meaning !== undefined && meaning.type === "character" && meaning.category === TexTokenizer.RIGHT_BRACE;
    }

    private clineRange(): readonly [number, number] {
        // ltxtabular: \cline{i-j} rules columns i to j.
        const text: string = this.parser.expandText(this.parser.macros.readArgument("cline"));
        const match: RegExpExecArray | null = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(text);
        if (match === null) {
            this.parser.problem("Missing number, treated as zero");
            return [0, -1];
        }
        return [Number.parseInt(match[1], 10) - 1, Number.parseInt(match[2], 10) - 1];
    }

    private topLines(row: TexRow, lines: number, clines: ReadonlyArray<readonly [number, number]>): void {
        // A rule above a row borders the top of its cells; \cline only of the cells in its columns.
        let column: number = 0;
        for (const cell of row.cells) {
            if (lines > 0) {
                cell.borderTop = this.rule(lines);
            } else if (clines.some((range: readonly [number, number]) => range[0] <= column + cell.span - 1 && range[1] >= column)) {
                cell.borderTop = this.rule(1);
            }
            column += cell.span;
        }
    }

    private bottomLines(row: TexRow, lines: number, clines: ReadonlyArray<readonly [number, number]>): void {
        let column: number = 0;
        for (const cell of row.cells) {
            if (lines > 0) {
                cell.borderBottom = this.rule(lines);
            } else if (clines.some((range: readonly [number, number]) => range[0] <= column + cell.span - 1 && range[1] >= column)) {
                cell.borderBottom = this.rule(1);
            }
            column += cell.span;
        }
    }

    private row(context: TexContext, row: TexRow): string {
        // The cells of one row; returns "row" when another row follows.
        const parser: TexParser = this.parser;
        let index: number = 0;
        let cursor: number = 0;
        let merge: boolean = false;
        for (;;) {
            const column: TexColumn | undefined = this.columnAt(context, index);
            if (column === undefined) {
                return "row";
            }
            const start: number = context.logical[index];
            if (!merge) {
                cursor = this.material(context, row, cursor, start);
            }
            let span: number = 1;
            let override: TexColumn | undefined;
            let omit: boolean = false;
            const first: TexToken | undefined = parser.macros.nonBlank();
            const firstName: string | undefined = first === undefined ? undefined : parser.macros.primitiveName(first);
            if (firstName === "multicolumn") {
                span = Math.max(1, parser.integer(parser.macros.readArgument("multicolumn")));
                const preamble: TexPreamble = this.preamble(parser.macros.readArgument("multicolumn"), context.math
                    ? parser.rem(parser.state.integer("arraycolsep")) : parser.rem(parser.state.integer("tabcolsep")));
                override = preamble.columns[preamble.logical[0]];
                const leading: ReadonlyArray<TexToken> = preamble.columns.slice(0, preamble.logical[0]).flatMap((item: TexColumn) => item.material ?? []);
                const trailing: ReadonlyArray<TexToken> = preamble.columns.slice(preamble.logical[0] + 1).flatMap((item: TexColumn) => item.material ?? []);
                override = { ...override, before: [...leading, ...override.before], after: [...override.after, ...trailing] };
                parser.macros.backList(parser.macros.readArgument("multicolumn"));
                for (let next: number = index + 1; next < index + span; next++) {
                    this.columnAt(context, next);
                }
            } else if (firstName === "omit") {
                omit = true;
            } else if (first !== undefined) {
                parser.macros.backInput(first);
            }
            const lastIndex: number = Math.min(index + span - 1, context.logical.length - 1);
            const end: number = Math.max(start, context.logical[lastIndex]);
            const result: TexCellResult = this.cell(context, override ?? column, index, omit);
            const cell: TexCell = result.cell;
            cell.span = end - start + 1;
            if (override === undefined) {
                const endColumn: TexColumn = context.columns[end];
                cell.paddingEnd = endColumn.paddingEnd;
                if (endColumn.borderEnd !== undefined) {
                    cell.borderEnd = endColumn.borderEnd;
                } else {
                    delete cell.borderEnd;
                }
            }
            if (merge && row.cells.length > 0) {
                this.mergeCells(row.cells[row.cells.length - 1], cell);
            } else {
                row.cells.push(cell);
            }
            merge = false;
            cursor = end + 1;
            index += span;
            if (context.generator === "" && context.periodic < 0 && index >= context.logical.length) {
                cursor = this.material(context, row, cursor, context.columns.length);
            }
            if (result.reason !== "cell") {
                return "done";
            }
            const kind: string = this.cellKind(parser.cellToken as TexToken);
            if (kind === "&" || kind === "span") {
                if (this.columnAt(context, index) === undefined) {
                    parser.problem(context.layout === "eqnarray" ? "Too many columns in eqnarray environment" : OVERFLOW);
                    return "row";
                }
                merge = kind === "span";
                continue;
            }
            if (kind === "\\") {
                this.rowBreak(context, row);
            }
            return "row";
        }
    }

    private mergeCells(target: TexCell, cell: TexCell): void {
        // tex.web §789: \span joins the next cell to this one.
        if (target.list !== undefined && cell.list !== undefined) {
            target.list.push(...cell.list);
        }
        if (target.text !== undefined && cell.text !== undefined) {
            target.text.push(...cell.text);
        }
        target.span += cell.span;
        target.paddingEnd = cell.paddingEnd;
        if (cell.borderEnd !== undefined) {
            target.borderEnd = cell.borderEnd;
        }
    }

    private cellKind(token: TexToken): string {
        if (token.category === TexTokenizer.TAB_MARK) {
            return "&";
        }
        const name: string | undefined = this.parser.macros.primitiveName(token);
        if (name === "span") {
            return "span";
        }
        if (name === "\\") {
            return "\\";
        }
        return "cr";
    }

    private rowBreak(context: TexContext, row: TexRow): void {
        // LaTeX's \\ takes a star and an optional space after the row; amsmath reads the bracket only right after the command.
        const macros: TexMacros = this.parser.macros;
        macros.readStar();
        let space: Array<TexToken> | undefined;
        if (context.amsBreak) {
            const next: TexToken | undefined = macros.getNext();
            if (next !== undefined) {
                macros.backInput(next);
                if (next.category === TexTokenizer.OTHER && next.text === "[") {
                    space = macros.readOptional("\\");
                }
            }
        } else {
            space = macros.readOptional("\\");
        }
        if (space !== undefined) {
            row.depth = this.parser.rem(this.parser.dimension(space));
        }
    }

    private material(context: TexContext, row: TexRow, from: number, to: number): number {
        // The material of @ and ! between two columns, set in the cell mode of the alignment.
        const parser: TexParser = this.parser;
        for (let position: number = from; position < to; position++) {
            const column: TexColumn = context.columns[position];
            const cell: TexCell = { span: 1, align: "center", paddingStart: 0, paddingEnd: 0, style: context.style };
            if (column.material !== undefined) {
                if (context.math) {
                    const [list, version]: readonly [TexList, string] = parser.versionedArgument(column.material);
                    cell.list = list;
                    cell.version = version;
                    cell.fonts = parser.mathFonts.length;
                } else {
                    cell.text = parser.textArgument(column.material, TexParser.HBOX);
                }
            } else if (context.math) {
                cell.list = [];
            } else {
                cell.text = [];
            }
            row.cells.push(cell);
        }
        return Math.max(from, to);
    }

    private cell(context: TexContext, column: TexColumn, index: number, omit: boolean): TexCellResult {
        // tex.web §785 and §789: the template's u part before the cell and its v part when the cell ends.
        const parser: TexParser = this.parser;
        parser.state.enterGroup(TexState.ALIGN_GROUP);
        const after: ReadonlyArray<TexToken> = omit ? [] : column.after;
        let inserted: boolean = after.length === 0;
        if (!omit) {
            parser.macros.backList(column.before);
        }
        const cell: TexCell = { span: 1, align: column.align, paddingStart: column.paddingStart, paddingEnd: column.paddingEnd, style: context.style };
        if (column.width !== undefined) {
            cell.width = column.width;
        }
        if (column.borderStart !== undefined) {
            cell.borderStart = column.borderStart;
        }
        if (column.borderEnd !== undefined) {
            cell.borderEnd = column.borderEnd;
        }
        let reason: string;
        if (context.math) {
            const list: TexList = [];
            if (context.emptyOrd && index % 2 === 1) {
                // amsmath: the second column of a pair starts with {}, so that a relation there is spaced as after an ordinary atom.
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "list", list: [] } });
            }
            const saved: readonly [number, boolean] = parser.setMode(3, true);
            parser.state.define(parser.state.registers, "fam", -1, false);
            for (;;) {
                reason = parser.mathList(list, TexState.ALIGN_GROUP, false);
                if (!inserted && (reason === "cell" || reason === "end")) {
                    inserted = true;
                    parser.macros.backInput(parser.cellToken as TexToken);
                    parser.macros.backList(after);
                    continue;
                }
                break;
            }
            parser.restoreMode(saved);
            this.fills(cell, list);
            cell.list = list;
            // A cell of a math alignment is a formula of its own, whose fonts are those in force where it ends.
            cell.version = parser.version();
            cell.fonts = parser.mathFonts.length;
        } else {
            const items: TexHList = [];
            const paragraph: boolean = column.width !== undefined || context.vbox;
            const saved: readonly [number, boolean] = parser.setMode(paragraph ? 1 : 2, true);
            const indent: number = parser.parindent;
            parser.parindent = 0;
            for (;;) {
                reason = parser.textList(items, TexState.ALIGN_GROUP, paragraph ? TexParser.VBOX : TexParser.HBOX);
                if (!inserted && (reason === "cell" || reason === "end")) {
                    inserted = true;
                    parser.macros.backInput(parser.cellToken as TexToken);
                    parser.macros.backList(after);
                    continue;
                }
                break;
            }
            parser.parindent = indent;
            parser.restoreMode(saved);
            this.textFills(cell, items);
            cell.text = items;
        }
        parser.leaveGroup();
        return { cell, reason };
    }

    private fills(cell: TexCell, list: TexList): void {
        // \hfil and \hfill at the edges of a cell set it flush right, flush left or centered, as TeX's glue would.
        const head: TexNode | undefined = list[0];
        const tail: TexNode | undefined = list.length > 1 ? list[list.length - 1] : undefined;
        const leading: boolean = head !== undefined && head.kind === "space" && head.fill;
        const trailing: boolean = tail !== undefined && tail.kind === "space" && tail.fill;
        if (!leading && !trailing) {
            return;
        }
        if (trailing) {
            list.pop();
        }
        if (leading) {
            list.shift();
        }
        cell.align = leading && trailing ? "center" : (leading ? "right" : "left");
    }

    private textFills(cell: TexCell, items: TexHList): void {
        const first: TexHItem | undefined = items.find((item: TexHItem) => item.kind !== "indent");
        const last: TexHItem | undefined = items[items.length - 1];
        const leading: boolean = first !== undefined && first.kind === "hspace" && first.fill;
        const trailing: boolean = last !== undefined && last.kind === "hspace" && last.fill && last !== first;
        if (!leading && !trailing) {
            return;
        }
        if (trailing) {
            items.pop();
        }
        if (leading) {
            items.splice(items.indexOf(first as TexHItem), 1);
        }
        cell.align = leading && trailing ? "center" : (leading ? "right" : "left");
    }

    halign(target: TexTarget): void {
        // tex.web §774: \halign to w{preamble\cr rows}, the preamble a template u#v for each column, && starting the periodic part.
        this.alignment(target, false);
    }

    valign(target: TexTarget): void {
        // tex.web §774: \valign is \halign with rows and columns exchanged.
        this.alignment(target, true);
    }

    private alignment(target: TexTarget, transposed: boolean): void {
        const parser: TexParser = this.parser;
        const width: number | undefined = parser.boxSpecification();
        parser.macros.scanLeftBrace();
        const context: TexContext = this.context(undefined, false, -1, "halign");
        context.halign = true;
        context.vbox = transposed;
        this.templates(context);
        if (context.logical.length === 0) {
            context.logical.push(0);
            context.columns.push(this.column("left", 0));
        }
        if (width !== undefined) {
            context.width = width;
        }
        const saved: readonly [number, boolean] = parser.setMode(transposed ? 1 : 2, true);
        let table: TexTable = this.build(context);
        parser.restoreMode(saved);
        if (transposed) {
            table = this.transpose(table);
        }
        if (target.math !== undefined) {
            target.math.push({ kind: "atom", texClass: "ord", nucleus: table });
            return;
        }
        const items: TexHList = target.text as TexHList;
        items.push({ kind: "box", nucleus: table, size: parser.size() });
        if (target.mode === TexParser.PARAGRAPH) {
            items.push({ kind: "par" });
            parser.macros.mode = 1;
        }
    }

    private templates(context: TexContext): void {
        // tex.web §777 to §784: the preamble is read without expansion, except after \span and for \tabskip glue.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        let current: Array<TexToken> = [];
        let before: Array<TexToken> | undefined;
        let depth: number = 0;
        const finish: () => void = (): void => {
            const column: TexColumn = this.column("left", 0);
            if (before === undefined) {
                parser.problem("Missing # inserted in alignment preamble");
                column.before = current;
            } else {
                column.before = before;
                column.after = current;
            }
            context.logical.push(context.columns.length);
            context.columns.push(column);
            current = [];
            before = undefined;
        };
        for (;;) {
            const token: TexToken = macros.needNext("halign");
            if (depth === 0 && token.category === TexTokenizer.TAB_MARK) {
                if (current.length === 0 && before === undefined && context.periodic < 0) {
                    context.periodic = context.logical.length;
                    continue;
                }
                finish();
                continue;
            }
            const name: string | undefined = macros.primitiveName(token);
            if (depth === 0 && (name === "cr" || name === "crcr")) {
                finish();
                return;
            }
            if (name === "tabskip") {
                macros.scanOptionalEquals();
                macros.scanGlue(false);
                continue;
            }
            if (name === "span") {
                const next: TexToken = macros.needNext("halign");
                if (macros.isExpandable(next)) {
                    macros.expandToken(next);
                } else {
                    macros.backInput(next);
                }
                continue;
            }
            if (token.category === TexTokenizer.PARAMETER && depth === 0) {
                if (before !== undefined) {
                    parser.problem("Only one # is allowed per tab");
                    continue;
                }
                before = current;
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
    }

    private transpose(table: TexTable): TexTable {
        const rows: Array<TexRow> = [];
        const cellRows: ReadonlyArray<TexRow> = table.rows.filter((row: TexRow) => row.intertext === undefined);
        for (let column: number = 0; column < table.columns; column++) {
            const row: TexRow = { cells: [], depth: 0, gap: 0 };
            for (const source of cellRows) {
                const cell: TexCell | undefined = source.cells[column];
                row.cells.push(cell === undefined ? { span: 1, align: "left", paddingStart: 0, paddingEnd: 0, style: -1, text: [] } : { ...cell, span: 1 });
            }
            rows.push(row);
        }
        return { ...table, rows, columns: cellRows.length, pairs: Math.ceil(cellRows.length / 2) };
    }

    private cd(list: TexList, terminator: string): void {
        // amscd: an \halign of centered text-style cells, @ active so that its arrows add the & of their own columns.
        const parser: TexParser = this.parser;
        parser.state.define(parser.state.mathcodes, 0x40, 0x8000, false);
        parser.state.define(parser.state.active, "@", { type: "primitive", name: "@cd", code: 1 }, false);
        const context: TexContext = this.context(terminator, true, 1, "cd");
        context.generator = "center";
        context.rowGap = 0.3 * parser.size() / 10;
        const table: TexTable = this.build(context);
        list.push({ kind: "atom", texClass: "ord", nucleus: table });
    }

    private cdArrow(target: TexTarget): string | undefined {
        // amscd: @>a>b> and @<a<b< are horizontal arrows in a column of their own, @VaVbV and @AaAbA vertical arrows followed by
        // an empty column, @= a long equal sign, @| a double bar, @. an empty place.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            return undefined;
        }
        const next: TexToken = macros.needNext("@");
        const tab: TexToken = { category: TexTokenizer.TAB_MARK, text: "&" };
        const put: TexToken = parser.control("@cdput");
        const code: string = next.category === CONTROL ? "\\" + next.text : next.text;
        const enskip: TexNode = { kind: "space", width: 0.5 * parser.size() / 10, unit: "rem", fill: false };
        const minimum: number = parser.rem(parser.state.integer("minCDarrowwidth")) * 10 / parser.size();
        switch (code) {
            case ">":
            case ")":
            case "<":
            case "(": {
                const right: boolean = code === ">" || code === ")";
                const over: TexList = parser.mathArgument(this.delimited(code, "@"));
                const under: TexList = parser.mathArgument(this.delimited(code, "@"));
                const arrow: TexNucleus = { kind: "delimiter", text: right ? "→" : "←", size: minimum, inline: true };
                const stack: TexNucleus = { kind: "stack", base: [{ kind: "atom", texClass: "ord", nucleus: arrow }], over };
                if (under.length > 0) {
                    stack.under = under;
                }
                this.pending.push(enskip, { kind: "atom", texClass: "rel", nucleus: stack }, enskip);
                macros.backList([tab, put, tab]);
                return undefined;
            }
            case "A":
            case "V": {
                const left: TexList = parser.mathArgument(this.delimited(code, "@"));
                const right: TexList = parser.mathArgument(this.delimited(code, "@"));
                const arrow: TexNucleus = { kind: "delimiter", text: code === "A" ? "↑" : "↓", size: BIG_SIZE * this.bigUnit(), inline: false };
                list.push(this.cdLabel(left, -100));
                list.push({ kind: "atom", texClass: "ord", nucleus: arrow });
                list.push(this.cdLabel(right, 0));
                macros.backList([tab, tab]);
                return undefined;
            }
            case "=": {
                const equals: TexNucleus = { kind: "delimiter", text: "=", size: minimum, inline: true };
                this.pending.push(enskip, { kind: "atom", texClass: "rel", nucleus: equals }, enskip);
                macros.backList([tab, put, tab]);
                return undefined;
            }
            case "|":
            case "\\vert":
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "delimiter", text: "‖", size: BIG_SIZE * this.bigUnit(), inline: false } });
                macros.backList([tab, tab]);
                return undefined;
            case ".":
                macros.backList([tab, tab]);
                return undefined;
            case "@":
                parser.symbol(list, 0, 0, 0x40);
                return undefined;
            default:
                parser.problem("Invalid use of @");
                macros.backInput(next);
                parser.symbol(list, 0, 0, 0x40);
                return undefined;
        }
    }

    private bigUnit(): number {
        // amsmath: \big is a delimiter for a box 1.2 times the height of \strutbox, 0.7\baselineskip, in em of the text font.
        const parser: TexParser = this.parser;
        return 1.2 * 0.7 * parser.rem(parser.state.glue("baselineskip").width) * 10 / parser.size();
    }

    private cdLabel(list: TexList, shift: number): TexAtom {
        // amscd: the labels of a vertical arrow are \llap and \rlap boxes in script style, centered on the axis.
        const body: TexList = [{ kind: "style", style: 2 }, ...list];
        return { kind: "atom", texClass: "ord", nucleus: { kind: "padded", body, width: 0, shift, phantom: false } };
    }

    private delimited(delimiter: string, name: string): Array<TexToken> {
        // The text up to the delimiter at brace level zero, as a macro with a delimited parameter reads it.
        const macros: TexMacros = this.parser.macros;
        const result: Array<TexToken> = [];
        let depth: number = 0;
        for (;;) {
            const token: TexToken = macros.needNext(name);
            if (depth === 0 && token.category !== CONTROL && token.category !== TexTokenizer.ACTIVE && token.text === delimiter) {
                return result;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            }
            result.push(token);
        }
    }
}
