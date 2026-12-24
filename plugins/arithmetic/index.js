export const name = "dsh-kit-arithmetic";
export const inject = ["tools"];

const fields = { expression: { type: "string", minLength: 1, maxLength: 240 } };
function run({ expression }) {
  if (typeof expression !== "string" || !expression.trim() || expression.length > 240) throw Error("Provide an expression of 1 to 240 characters");
  const parts = expression.match(/[0-9]+(?:\.[0-9]+)?|\.[0-9]+|[^\s]/gu);
  let index = 0;
  function check(n) {
    if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) throw Error("Value outside the supported range");
    return n;
  }
  function atom(depth) {
    if (depth > 24) throw Error("Nesting exceeds 24 levels");
    const t = parts[index++];
    if (t === "+" || t === "-") return (t === "-" ? -1 : 1) * atom(depth + 1);
    if (t === "(") {
      const n = sum(depth + 1);
      if (parts[index++] !== ")") throw Error("Unmatched parenthesis");
      return n;
    }
    if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(t)) throw Error("Expected a decimal number");
    return check(Number(t));
  }
  function product(depth) {
    let n = atom(depth);
    while (["*", "/"].includes(parts[index])) {
      const op = parts[index++], y = atom(depth);
      if (op === "/" && y === 0) throw Error("Cannot divide by zero");
      n = check(op === "*" ? n * y : n / y);
    }
    return n;
  }
  function sum(depth) {
    let n = product(depth);
    while (["+", "-"].includes(parts[index])) {
      const op = parts[index++], y = product(depth);
      n = check(op === "+" ? n + y : n - y);
    }
    return n;
  }
  const value = sum(0);
  if (index !== parts.length) throw Error("Unexpected trailing input");
  return { value };
}

const required = Object.keys(fields).filter(key => key !== "marginMs");

export function apply(ctx) {
  ctx.tools.register({
    name: "bounded_arithmetic",
    description: "Check everyday calculations with decimals, signs and parentheses. Use up to 240 characters with decimal numbers and ASCII operators. Nest parentheses and signs up to 24 levels. Division by zero, non-finite values and magnitudes above Number.MAX_SAFE_INTEGER are rejected. Returns JSON text.",
    parameters: { type: "object", properties: fields, required, additionalProperties: false },
    output: { schema: {type:"string"}, render: (_args, value) => [{type:"text",text:value}] },
    async execute(args) {
      if (!args || typeof args !== "object" || Array.isArray(args)
        || !required.every(key => Object.hasOwn(args,key))
        || Object.keys(args).some(key => !Object.hasOwn(fields,key))) throw Error("Check the tool arguments");
      return JSON.stringify(run(args));
    }
  });
}
