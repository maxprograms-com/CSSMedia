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

import { existsSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { PdfLinearizer } from "./writer/PdfLinearizer.js";

class PdfLinearizeCli {

    run(argumentsList: ReadonlyArray<string>): number {
        if (argumentsList.length !== 2) {
            console.error(this.usage());
            return 2;
        }
        const input: string = resolvePath(argumentsList[0]);
        const output: string = resolvePath(argumentsList[1]);
        if (!existsSync(input)) {
            console.error("pdflinearize: input file not found: " + input);
            return 1;
        }
        try {
            new PdfLinearizer().linearize(input, output);
            return 0;
        } catch (error) {
            console.error("pdflinearize: " + (error instanceof Error ? error.message : String(error)));
            return 1;
        }
    }

    private usage(): string {
        return "Usage: node dist/pdflinearize.js <input.pdf> <output.pdf>";
    }
}

process.exitCode = new PdfLinearizeCli().run(process.argv.slice(2));
