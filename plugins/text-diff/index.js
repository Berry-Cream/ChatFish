export const name = "dsh-kit-text-diff";
export const inject = ["tools"];

const fields = { before: { type: "string", maxLength: 20000 }, after: { type: "string", maxLength: 20000 } };
function run({ before, after }) {
  for (const text of [before, after])
    if (typeof text !== "string" || text.length > 40000) throw Error("Provide two short strings");
  const a = Array.from(before), b = Array.from(after);
  if (Math.max(a.length, b.length) > 20000) throw Error("Each passage must fit within 20,000 code points");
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
    description: "Find the smallest single replacement that turns one text into another. Useful for proofreading and locating edits. Each input may contain up to 20,000 Unicode code points. Send only the passage to compare. The result includes the removed and added text. Returns JSON text.",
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
