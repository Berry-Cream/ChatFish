export const name = "dsh-kit-text-diff";
export const inject = ["tools"];

const fields = { before: { type: "string", maxLength: 20000 }, after: { type: "string", maxLength: 20000 } };
function run({ before, after }) {
  for (const text of [before, after])
    if (typeof text !== "string" || text.length > 40000) throw Error("需要两段短文本");
  const a = Array.from(before), b = Array.from(after);
  if (Math.max(a.length, b.length) > 20000) throw Error("段落过长");
  let start = 0, beforeEnd = a.length, afterEnd = b.length;
  while (start < beforeEnd && a[start] === b[start]) start++;
  while (beforeEnd > start && afterEnd > start && a[beforeEnd - 1] === b[afterEnd - 1]) {
    beforeEnd--; afterEnd--;
  }
  return { start, beforeEnd, afterEnd, removed: a.slice(start, beforeEnd).join(""), added: b.slice(start, afterEnd).join("") };
}

const required = Object.keys(fields).filter(key => key !== "marginMs");

export function apply(ctx) {
  ctx.tools.register({
    name: "text_change_span",
    description: "找出两版文本共同的开头和结尾，返回中间被替换的最小连续区间。适合校对、定位批注和版本预览。 两版各最多 20,000 个码点。仅传入需要比较的段落，返回结果包含变化原文。 返回 JSON 文本。",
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
