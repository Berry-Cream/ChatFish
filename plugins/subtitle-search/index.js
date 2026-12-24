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
  if (!short(query,80) || !query.trim() || !Array.isArray(cues) || cues.length > 500) throw Error("Check the query and number of cues");
  const needle = query.trim().toLowerCase(), matches = [];
  let truncated = false;
  for (const cue of cues) {
    if (!Number.isSafeInteger(cue?.startMs) || cue.startMs < 0 || !short(cue.text,500)
      || Object.keys(cue).length !== 2 || !Object.hasOwn(cue,"startMs") || !Object.hasOwn(cue,"text")) throw Error("Invalid subtitle cue");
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
    description: "Find matching subtitle lines and their start times in the timestamped cues you provide. Supply up to 500 cues with startMs and text. Each cue allows 500 Unicode code points and query allows 80. The tool returns the first 10 matches in input order and flags any truncation. Returns JSON text.",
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
