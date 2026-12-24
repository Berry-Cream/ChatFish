export const name = "dsh-kit-frame-times";
export const inject = ["tools"];

const fields = {
  durationMs: { type: "integer", minimum: 1, maximum: 86400000 },
  count: { type: "integer", minimum: 1, maximum: 120 },
  marginMs: { type: "integer", minimum: 1, maximum: 86400000 }
};
function run({ durationMs, count, marginMs = 250 }) {
  for (const [key, value] of Object.entries({durationMs, count, marginMs})) {
    if (!Number.isInteger(value) || value < 1 || value > fields[key].maximum) throw Error("时间或帧数超出范围");
  }
  const last = durationMs - Math.max(1, Math.min(marginMs, Math.floor(durationMs / 4)));
  if (count > last + 1) throw Error("时间点过密，请减少帧数");
  const timesMs = Array.from({length: count}, (_, i) =>
    count === 1 ? Math.floor(last / 2) : Math.round(i * last / (count - 1)));
  return { timesMs };
}

const required = Object.keys(fields).filter(key => key !== "marginMs");

export function apply(ctx) {
  ctx.tools.register({
    name: "video_frame_times",
    description: "给定媒体实测时长和帧数，列出均匀取样的毫秒时间点。适合先规划预览图或控制抽帧次数。 durationMs 为正整数，最多 24 小时。count 为 1 到 120。可选 marginMs 默认为 250 毫秒，片尾余量上限为时长的四分之一向下取整，至少预留 1 毫秒。时间点必须能区分。 返回 JSON 文本。",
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
