export const name = "dsh-kit-expression-check";
export const inject = ["tools"];

const passage = { type: "string", maxLength: 600 };
const fields = {
  draft: passage,
  recent: { type: "array", maxItems: 12, items: passage },
  minLength: { type: "integer", minimum: 1, maximum: 600 }
};

function points(text) {
  if (typeof text !== "string" || text.length > 1200) throw Error("Check passage");
  const chars = Array.from(text);
  if (chars.length > 600) throw Error("Passage too long");
  return chars;
}

// suffix[j] stores the common suffix length at the previous draft position.
// Reading from right to left keeps the previous row available in one array.
function longest(draft, source, minimum) {
  const suffix = new Uint16Array(source.length + 1);
  let best = null;
  let lastContent = -1;
  for (let i = 0; i < draft.length; i++) {
    if (draft[i].trim()) lastContent = i;
    for (let j = source.length - 1; j >= 0; j--) {
      suffix[j + 1] = draft[i] === source[j] ? suffix[j] + 1 : 0;
      // For a self-comparison keep only the earlier, disjoint occurrence.
      const length = draft === source ? Math.min(suffix[j + 1], i - j) : suffix[j + 1];
      if (length < minimum || i - length + 1 > lastContent) continue;
      const draftStart = i - length + 1, sourceStart = j - length + 1;
      if (!best || length > best.length || (length === best.length
        && draftStart === best.draftStart && sourceStart < best.sourceStart))
        best = { draftStart, sourceStart, length };
    }
  }
  return best;
}

function run({ draft, recent, minLength }) {
  if (!Array.isArray(recent) || recent.length > 12
    || !Number.isInteger(minLength) || minLength < 1 || minLength > 600)
    throw Error("Check the recent replies and minimum length");
  const chars = points(draft);
  const previous = [];
  for (const [index, reply] of recent.entries()) {
    const match = longest(chars, points(reply), minLength);
    if (match) previous.push({ index, ...match });
  }
  return { withinDraft: longest(chars, chars, minLength), previous };
}

const required = Object.keys(fields);

export function apply(ctx) {
  ctx.tools.register({
    name: "expression_check",
    description: "Locate exact repeats within a draft and across earlier replies. Use the positions to decide whether to keep the wording. Supply one draft and up to 12 earlier replies, each at most 600 Unicode code points. Choose a minimum match length from 1 to 600. Returns JSON text.",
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
