export const name = "dsh-kit-frame-times";
export const inject = ["tools"];

const fields = {
  durationMs: { type: "integer", minimum: 1, maximum: 86400000 },
  count: { type: "integer", minimum: 1, maximum: 120 },
  marginMs: { type: "integer", minimum: 1, maximum: 86400000 }
};
function run({ durationMs, count, marginMs = 250 }) {
  for (const [key, value] of Object.entries({durationMs, count, marginMs})) {
    if (!Number.isInteger(value) || value < 1 || value > fields[key].maximum) throw Error("Check the duration, margin and frame count");
  }
  const last = durationMs - Math.max(1, Math.min(marginMs, Math.floor(durationMs / 4)));
  if (count > last + 1) throw Error("Use fewer frames to keep timestamps distinct");
  const timesMs = Array.from({length: count}, (_, i) =>
    count === 1 ? Math.floor(last / 2) : Math.round(i * last / (count - 1)));
  return { timesMs };
}

const required = Object.keys(fields).filter(key => key !== "marginMs");

export function apply(ctx) {
  ctx.tools.register({
    name: "video_frame_times",
    description: "Plan evenly spaced preview frames using the measured duration of a clip. Returns timestamps in milliseconds. Use a positive integer durationMs up to 24 hours and an integer count from 1 to 120. Optional marginMs defaults to 250. The end margin is capped at a quarter of the duration rounded down, with at least 1 ms reserved. Timestamps must be distinct. Returns JSON text.",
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
