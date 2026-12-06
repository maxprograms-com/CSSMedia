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

import { TEX_ALIASES, TEX_GREEK, TEX_NEGATIONS, TEX_SYMBOLS } from "./generated/TexData.js";

export interface TexSymbol {
    name: string;
    codepoint: number;
    texClass: string;
}

export class TexSymbols {

    private readonly names: Map<string, TexSymbol> = new Map<string, TexSymbol>();
    private readonly codepoints: Map<number, TexSymbol> = new Map<number, TexSymbol>();
    private readonly aliases: Map<string, string> = new Map<string, string>(TEX_ALIASES);
    private readonly greek: ReadonlySet<string> = new Set<string>(TEX_GREEK);
    private readonly negations: Map<string, string> = new Map<string, string>(TEX_NEGATIONS);

    constructor() {
        for (const [name, codepoint, texClass] of TEX_SYMBOLS) {
            const symbol: TexSymbol = { name, codepoint, texClass };
            this.names.set(name, symbol);
            this.codepoints.set(codepoint, symbol);
        }
    }

    named(name: string): TexSymbol | undefined {
        let current: string = name;
        const visited: Set<string> = new Set<string>();
        while (this.aliases.has(current) && !visited.has(current)) {
            visited.add(current);
            current = this.aliases.get(current) as string;
        }
        return this.names.get(current);
    }

    entry(name: string): TexSymbol | undefined {
        return this.names.get(name);
    }

    character(codepoint: number): TexSymbol | undefined {
        return this.codepoints.get(codepoint);
    }

    greekLetter(name: string): TexSymbol | undefined {
        if (!this.greek.has(name)) {
            return undefined;
        }
        return this.names.get("mup" + name);
    }

    negation(name: string): TexSymbol | undefined {
        const target: string | undefined = this.negations.get(name);
        return target === undefined ? undefined : this.named(target);
    }
}
