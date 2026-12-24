export const name = "dsh-kit-interest-filter";
export const inject = ["tools"];

const examples = {
  type: "array", maxItems: 20, description: "Each example requires all of its literal terms",
  items: { type: "array", minItems: 1, maxItems: 4,
    items: { type: "string", minLength: 1, maxLength: 64 } }
};
const fields = {
  text: { type: "string", maxLength: 2000 },
  positive: examples, negative: examples
};

function clean(value, max) {
  if (typeof value !== "string" || value.length > max * 2 || Array.from(value).length > max)
    throw Error("Check the text or term length");
  return value.normalize("NFKC").trim().toLowerCase();
}

function contains(text, term) {
  const word = char => char && /[a-z0-9_]/.test(char);
  for (let at = text.indexOf(term); at !== -1; at = text.indexOf(term, at + 1)) {
    if (word(term[0]) && word(text[at - 1])) continue;
    if (word(term.at(-1)) && word(text[at + term.length])) continue;
    return true;
  }
  return false;
}

function match(text, rules) {
  if (!Array.isArray(rules) || rules.length > 20) throw Error("Check the example count");
  const matches = [];
  for (const [index, rule] of rules.entries()) {
    if (!Array.isArray(rule) || rule.length < 1 || rule.length > 4) throw Error("Check example terms");
    const terms = Array.from(rule, value => clean(value, 64));
    if (terms.includes("")) throw Error("Empty term");
    if (terms.every(term => contains(text, term))) matches.push(index);
  }
  return matches;
}

function run(args) {
  const text = clean(args.text, 2000);
  const positive = match(text, args.positive);
  const negative = match(text, args.negative);
  const decision = positive.length && !negative.length ? "candidate"
    : negative.length && !positive.length ? "skip" : "review";
  return { decision, positive, negative };
}

const required = Object.keys(fields);

export function apply(ctx) {
  ctx.tools.register({
    name: "interest_filter",
    description: "Compare a message with positive and negative examples. Return the matching rule indexes and flag uncertain cases. Supply up to 2,000 Unicode code points of text and 20 examples per side. Each example holds 1–4 terms of up to 64 code points each. Returns JSON text.",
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
