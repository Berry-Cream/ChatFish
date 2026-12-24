export const name = "dsh-kit-arithmetic";
export const inject = ["tools"];

const fields = { expression: { type: "string", minLength: 1, maxLength: 240 } };
function run({ expression }) {
  if (typeof expression !== "string" || !expression.trim() || expression.length > 240) throw Error("算式长度错误");
  const parts = expression.match(/[0-9]+(?:\.[0-9]+)?|\.[0-9]+|[^\s]/gu);
  let index = 0;
  function check(n) {
    if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) throw Error("超出运算范围");
    return n;
  }
  function atom(depth) {
    if (depth > 24) throw Error("嵌套过深");
    const t = parts[index++];
    if (t === "+" || t === "-") return (t === "-" ? -1 : 1) * atom(depth + 1);
    if (t === "(") {
      const n = sum(depth + 1);
      if (parts[index++] !== ")") throw Error("括号不匹配");
      return n;
    }
    if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(t)) throw Error("需要十进制数");
    return check(Number(t));
  }
  function product(depth) {
    let n = atom(depth);
    while (["*", "/"].includes(parts[index])) {
      const op = parts[index++], y = atom(depth);
      if (op === "/" && y === 0) throw Error("除数不能为零");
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
  if (index !== parts.length) throw Error("多余的符号");
  return { value };
}

const required = Object.keys(fields).filter(key => key !== "marginMs");

export function apply(ctx) {
  ctx.tools.register({
    name: "bounded_arithmetic",
    description: "计算带小数、括号和正负号的四则算式，适合检查普通数量和估算。 expression 最多 240 个字符，使用半角符号和十进制数。括号和连续符号最多嵌套 24 层。拒绝除零、非有限值和绝对值超过安全整数上限的结果。 返回 JSON 文本。",
    parameters: { type: "object", properties: fields, required, additionalProperties: false },
    output: { schema: {type:"string"}, render: (_args, value) => [{type:"text",text:value}] },
    async execute(args) {
      if (!args || typeof args !== "object" || Array.isArray(args)
        || !required.every(key => Object.hasOwn(args,key))
        || Object.keys(args).some(key => !Object.hasOwn(fields,key))) throw Error("请检查工具参数");
      return JSON.stringify(run(args));
    }
  });
}
