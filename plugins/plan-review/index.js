export const name = "dsh-kit-plan-review";
export const inject = ["tools"];

const id = { type: "string", minLength: 1, maxLength: 48 };
const time = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const flag = { type: "boolean" };
const fields = {
  id, kind: { type: "string", enum: ["plan", "memo"] },
  now: time, due: time, expires: time,
  status: { type: "string", enum: ["pending", "cancelled", "done", "uncertain"] },
  reservedIds: { type: "array", maxItems: 100, items: id },
  humanWaiting: flag, authorized: flag, quiet: flag, busy: flag, windowOpen: flag,
  interestReady: { ...flag, description: "For memos only, interest is sufficient" },
  gapReached: { ...flag, description: "For memos only, enough time has passed" },
  appointment: { ...flag, description: "For memos only, an existing appointment takes precedence" }
};

function validId(value) {
  return typeof value === "string" && value.length <= 96 && value !== ""
    && value.trim() === value && Array.from(value).length <= 48;
}

function run(args) {
  if (!validId(args.id) || !Array.isArray(args.reservedIds) || args.reservedIds.length > 100)
    throw Error("Check the item and reservation IDs");
  for (const key of args.reservedIds) if (!validId(key)) throw Error("Invalid reservation ID");
  for (const [key, schema] of Object.entries(fields)) {
    const value = args[key];
    if ((schema.enum && !schema.enum.includes(value))
      || (schema.type === "boolean" && typeof value !== "boolean")
      || (schema.type === "integer" && (!Number.isSafeInteger(value) || value < 0)))
      throw Error("Invalid time or state");
  }
  if (args.expires <= args.due) throw Error("Expiry must follow the due time");

  const result = (decision, reason) => ({ decision, reason });
  if (args.status === "uncertain") return result("review", "check-receipt");
  if (args.status !== "pending") return result("skip", args.status);
  if (args.reservedIds.includes(args.id)) return result("skip", "duplicate");
  if (args.now >= args.expires) return result("skip", "expired");
  if (!args.authorized) return result("skip", "no-permission");
  if (args.humanWaiting) return result("defer", "human-first");
  if (args.now < args.due) return result("defer", "early");
  if (args.quiet) return result("defer", "quiet");
  if (args.busy) return result("defer", "busy");
  if (!args.windowOpen) return result("defer", "window-closed");
  if (args.kind === "memo") {
    if (args.appointment) return result("defer", "appointment");
    if (!args.interestReady) return result("defer", "low-interest");
    if (!args.gapReached) return result("defer", "too-soon");
  }
  return result("candidate", args.kind);
}

const required = Object.keys(fields);

export function apply(ctx) {
  ctx.tools.register({
    name: "plan_review",
    description: "Check whether one planned activity or memo can be considered now. Give human messages priority and explain any hold. Provide explicit Unix times in seconds, current state and up to 100 reserved IDs. IDs allow 1–48 Unicode code points. This tool never schedules or sends anything. Returns JSON text.",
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
