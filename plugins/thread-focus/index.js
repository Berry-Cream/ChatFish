export const name = "dsh-kit-thread-focus";
export const inject = ["tools"];

const label = { type: "string", minLength: 1, maxLength: 48 };
const message = {
  type: "object", additionalProperties: false, required: ["group", "id", "speaker"],
  properties: { group: label, id: label, speaker: label, topic: label, replyTo: label }
};
const fields = {
  group: label, focus: { ...label, description: "Message ID in this group" },
  messages: { type: "array", minItems: 1, maxItems: 100, items: message }
};

function valid(value) {
  return typeof value === "string" && value.length <= 96 && value.trim() === value
    && value !== "" && Array.from(value).length <= 48;
}

function run({ group, focus, messages }) {
  if (!valid(group) || !valid(focus) || !Array.isArray(messages)
    || messages.length < 1 || messages.length > 100) throw Error("Check the group, focus and messages");

  // Only earlier, unambiguous links can supply evidence for the current turn.
  const seen = new Map();
  const sources = new Map();
  const bySpeaker = new Map();
  let result;
  for (const row of messages) {
    if (!row || typeof row !== "object" || Array.isArray(row)
      || !message.required.every(key => Object.hasOwn(row, key))
      || Object.keys(row).some(key => !Object.hasOwn(message.properties, key) || !valid(row[key])))
      throw Error("Invalid message");
    if (row.group !== group) continue;
    if (seen.has(row.id)) throw Error("Repeated message ID in this group");
    const linked = Object.hasOwn(row, "replyTo");
    const parent = linked && seen.get(row.replyTo);
    const chain = [row.id, ...(parent?.chain ?? [])];
    const broken = linked && (!parent || parent.broken);
    const topics = new Set(parent?.topics);
    if (Object.hasOwn(row, "topic")) topics.add(row.topic);
    seen.set(row.id, { chain, broken, topics });

    const certain = !broken && topics.size === 1;
    const [topic] = topics;
    if (certain) {
      if (!sources.has(topic)) sources.set(topic, new Map());
      const people = sources.get(topic);
      if (!people.has(row.speaker)) people.set(row.speaker, []);
      people.get(row.speaker).push(row.id);
      if (!bySpeaker.has(row.speaker)) bySpeaker.set(row.speaker, new Set());
      bySpeaker.get(row.speaker).add(topic);
    }

    if (row.id === focus) {
      // A speaker's history suggests options but cannot establish membership.
      const hints = !linked && !topics.size ? bySpeaker.get(row.speaker) : topics;
      const candidates = Array.from(hints ?? []);
      const decision = broken ? "missing-source" : certain ? "focused"
        : candidates.length > 1 ? "ambiguous" : "unresolved";
      const participants = certain
        ? Array.from(sources.get(topic), ([speaker, ids]) => ({ speaker, ids: [...ids] })) : [];
      result = { decision, candidates, chain, participants };
    }
  }
  if (!result) throw Error("Focus message absent from this group");
  return result;
}

const required = Object.keys(fields);

export function apply(ctx) {
  ctx.tools.register({
    name: "thread_focus",
    description: "Trace a group reply to a topic and list speakers supported by message IDs. Supply 1–100 messages in chronological order. Use fictional labels of 1–48 Unicode code points for all fields. Returns JSON text.",
    parameters: { type: "object", properties: fields, required, additionalProperties: false },
    output: { schema: { type: "string" }, render: (_args, value) => [{ type: "text", text: value }] },
    async execute(args) {
      if (!args || typeof args !== "object" || Array.isArray(args)
        || !required.every(key => Object.hasOwn(args, key))
        || Object.keys(args).some(key => !Object.hasOwn(fields, key))) throw Error("Check the tool arguments");
      return JSON.stringify(run(args));
    }
  });
}
