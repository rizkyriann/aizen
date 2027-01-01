import { createHash } from "node:crypto";

function base32(value: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of value) bits += c.charCodeAt(0).toString(2).padStart(8, "0");
  let result = "";
  for (let i = 0; i < bits.length; i += 5) {
    result += alphabet[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  }
  return result.padEnd(Math.ceil(result.length / 8) * 8, "=");
}

function shift(value: string, amount: number) {
  return value.replace(/[a-z]/gi, c => {
    const start = c < "a" ? 65 : 97;
    return String.fromCharCode(start + (c.charCodeAt(0) - start + amount) % 26);
  });
}

const transforms = {
  base64: (s: string) => Buffer.from(s).toString("base64"),
  base32,
  hex: (s: string) => Buffer.from(s).toString("hex"),
  binary: (s: string) => Array.from(s, c => c.charCodeAt(0).toString(2).padStart(8, "0")).join(" "),
  percent: (s: string) => Array.from(s, c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0").toUpperCase()).join(""),
  rot13: (s: string) => shift(s, 13),
  caesar: (s: string) => shift(s, 3),
  decimal: (s: string) => Array.from(s, c => c.charCodeAt(0)).join(" "),
  unicode: (s: string) => Array.from(s, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")).join(""),
  reverse: (s: string) => Array.from(s).reverse().join(""),
  substitute: (s: string) => s.replace(/[A-Z0-9]/g, c =>
    String.fromCharCode((c <= "9" ? 105 : 155) - c.charCodeAt(0)))
};
type Transform = keyof typeof transforms;
type Recipe = readonly Transform[];

// Six ASCII bytes at most. The largest single expansion is binary (53 bytes);
// the two compound recipes expand by at most 2x and 3x respectively.
const recipes: readonly Recipe[] = [
  ["base64"], ["base32"], ["hex"], ["binary"], ["percent"], ["rot13"],
  ["caesar"], ["decimal"], ["unicode"], ["reverse"], ["substitute"],
  ["reverse", "hex"], ["rot13", "reverse", "percent"]
];

export function encode(source: string, recipe: Recipe): string {
  if (!/^S[1-9]\d{0,4}$/.test(source) || recipe.length < 1 || recipe.length > 3) {
    throw RangeError("Invalid fixture");
  }
  let value = source;
  for (const name of recipe) {
    value = transforms[name](value);
    if (value.length > 4096) throw RangeError("Intermediate exceeds 4 KiB");
  }
  return value;
}

export interface DecodingChallenge {
  recipe: Recipe;
  encoded: string;
  expectedResult: string;
}

export function challenge(seed: string, key: string, stage: number): DecodingChallenge {
  if (!Number.isInteger(stage) || stage < 1 || stage > 10000) throw RangeError("Invalid stage");
  const offset = createHash("sha256").update(JSON.stringify(["v1", seed, key])).digest()[0]!;
  const recipe = recipes[(offset + stage - 1) % recipes.length]!;
  const expectedResult = `S${stage}`;
  return { recipe: [...recipe], encoded: encode(expectedResult, recipe), expectedResult };
}
