// Conversion matrix: which outputs each input format offers, and with which engine.
// Same behaviour as src/universal_converter/matrix.py; both are checked against
// spec/cases/matrix.json.
import { isFormat, getFormat, orderKey } from "./formats";
import { PLATFORM, RULES, type Platform, type Rule } from "./spec";

export interface MatrixRule {
  inputs: string[];
  outputs: string[];
  engine: string;
  sameFormat: boolean;
}

/** Rules of routes.json that `platform` has an engine for. */
export function loadRules(platform: Platform = PLATFORM, rules: Rule[] = RULES): MatrixRule[] {
  return rules
    .filter((r) => r.engines[platform])
    .map((r) => ({
      inputs: r.inputs,
      outputs: r.outputs,
      engine: r.engines[platform] as string,
      sameFormat: r.same_format ?? true,
    }));
}

const byOrder = (a: string, b: string) => orderKey(a) - orderKey(b);

export class ConversionMatrix {
  readonly rules: MatrixRule[];
  private readonly available: (engine: string) => boolean;

  constructor(rules: MatrixRule[] = loadRules(), available: (engine: string) => boolean = () => true) {
    this.rules = rules;
    this.available = available;
    for (const rule of rules) {
      for (const id of [...rule.inputs, ...rule.outputs]) {
        if (!isFormat(id)) throw new Error(`unknown format in conversion matrix: ${id}`);
      }
    }
  }

  /** Engine converting `input` to `output`, or null. */
  route(input: string, output: string): string | null {
    for (const rule of this.rules) {
      if (rule.inputs.includes(input) && rule.outputs.includes(output)) {
        if (input === output && !rule.sameFormat) continue;
        if (this.available(rule.engine)) return rule.engine;
      }
    }
    return null;
  }

  /** Every output format reachable from `input`, in display order. */
  outputsFor(input: string): string[] {
    const found = new Set<string>();
    for (const rule of this.rules) {
      if (rule.inputs.includes(input) && this.available(rule.engine)) {
        for (const o of rule.outputs) {
          if (o !== input || rule.sameFormat) found.add(o);
        }
      }
    }
    return [...found].sort(byOrder);
  }

  /** Output formats valid for every input given; the inputs' own families first. */
  commonOutputs(inputs: Iterable<string>): string[] {
    const ids = new Set(inputs);
    const perInput = [...ids].map((id) => new Set(this.outputsFor(id)));
    const result = perInput.length
      ? [...perInput[0]].filter((o) => perInput.every((outs) => outs.has(o)))
      : [];
    const families = new Set([...ids].filter(isFormat).map((id) => getFormat(id).family));
    const key = (id: string): [number, number] => [families.has(getFormat(id).family) ? 0 : 1, orderKey(id)];
    return result.sort((a, b) => {
      const [fa, oa] = key(a);
      const [fb, ob] = key(b);
      return fa - fb || oa - ob;
    });
  }

  /** Input formats with at least one available route. */
  supportedInputs(): string[] {
    return this.knownInputs().filter((id) => this.outputsFor(id).length > 0);
  }

  /** Input formats with a route, available or not. */
  knownInputs(): string[] {
    return [...new Set(this.rules.flatMap((r) => r.inputs))].sort(byOrder);
  }
}
