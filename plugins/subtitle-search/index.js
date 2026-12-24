export const name = "dsh-kit-subtitle-search";
export const inject = ["tools"];

const fields = {
  query: { type: "string", minLength: 1, maxLength: 80 },
  cues: { type: "array", maxItems: 500, items: {type: "object", additionalProperties: false,
    properties: { startMs: {type:"integer", minimum:0, maximum: Number.MAX_SAFE_INTEGER}, text: {type:"string", maxLength:500} },
    required: ["startMs","text"] } }
};
function short(s, max) { return typeof s === "string" && s.length <= max*2 && Array.from(s).length <= max; }
function run({ query, cues }) {
  if (!short(query,80) || !query.trim() || !Array.isArray(cues) || cues.length > 500) throw Error("请核对关键词或字幕数量");
  const needle = query.trim().toLowerCase(), matches = [];
  let truncated = false;
  for (const cue of cues) {
    if (!Number.isSafeInteger(cue?.startMs) || cue.startMs < 0 || !short(cue.text,500)
      || Object.keys(cue).length !== 2 || !Object.hasOwn(cue,"startMs") || !Object.hasOwn(cue,"text")) throw Error("字幕格式错误");
    if (cue.text.toLowerCase().includes(needle)) {
      if (matches.length === 10) truncated = true;
      else matches.push({startMs: cue.startMs, text: cue.text});
    }
  }
  return { matches, truncated };
}

const required = Object.keys(fields).filter(key => key !== "marginMs");

export function apply(ctx) {
  ctx.tools.register({
    name: "subtitle_find",
    description: "按关键词查找一组带毫秒时间戳的字幕，返回匹配句和时间，适合定位引用、复听与跳转。 传入至多 500 条 cues，每条包含 startMs 和 text，单条最多 500 个码点。query 最多 80 个码点。按输入顺序返回前 10 条，并报告是否截断。 返回 JSON 文本。",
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
