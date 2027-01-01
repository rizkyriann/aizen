import { randomInt } from "node:crypto";

// RFC 4648, without padding. All intermediate strings are ASCII.
function base32(text: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, pending = 0, output = "";
  for (const char of text) {
    pending = (pending << 8) | char.charCodeAt(0);
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += alphabet[(pending >>> bits) & 31];
    }
  }
  if (bits) output += alphabet[(pending << (5 - bits)) & 31];
  return output;
}

const expanding = ["base64", "base64url", "base32", "hex"] as const;
const fixed = ["reverse", "rot13", "rot47", "swapcase"] as const;
type Operation = typeof expanding[number] | typeof fixed[number];

function apply(text: string, op: Operation) {
  switch (op) {
    case "base64": case "base64url": case "hex": return Buffer.from(text).toString(op);
    case "base32": return base32(text);
    case "reverse": return [...text].reverse().join("");
    case "rot13": return text.replace(/[a-z]/gi, c => {
      const start = c <= "Z" ? 65 : 97;
      return String.fromCharCode(start + (c.charCodeAt(0) - start + 13) % 26);
    });
    case "rot47": return text.replace(/[!-~]/g, c => String.fromCharCode(33 + (c.charCodeAt(0) - 33 + 47) % 94));
    case "swapcase": return text.replace(/[a-z]/gi, c => c <= "Z" ? c.toLowerCase() : c.toUpperCase());
  }
}

export function encode(expected: string, layers: number, previous?: readonly string[]) {
  const recipe: Operation[] = [];
  if (layers <= 3) {
    recipe.push("base64");
    if (layers >= 2) recipe.push("reverse");
    if (layers === 3) recipe.push("hex");
  } else {
    // At most five expansions, each at most doubling the 16-byte label (512 bytes).
    for (let i = 0; i < layers; i++) {
      const pool = i % 2 ? fixed : expanding;
      const choices = i === 0 ? expanding.filter(op => op !== previous?.at(-1)) : pool;
      recipe.push(choices[randomInt(choices.length)]!);
    }
  }
  const payload = recipe.reduce(apply, expected);
  return { payload, decode: recipe.reverse() };
}
