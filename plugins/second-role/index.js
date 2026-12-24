export const name = 'dsh-kit-second-role';
export const inject = ['tools'];

function checkKeys(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      !keys.every(k => Object.hasOwn(value, k)) ||
      Object.keys(value).some(k => !keys.includes(k))) {
    throw new TypeError('Unexpected fields or missing values');
  }
}

function text(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)) {
    throw new TypeError('Invalid text');
  }
  return value.trim();
}

function request(args) {
  checkKeys(args, ['question', 'context']);
  if (!Array.isArray(args.context) || args.context.length > 4) throw new TypeError('Provide at most four excerpts');
  return { role: 'reviewer', reason: 'invite', question: text(args.question, 600),
    context: Array.from(args.context, s => text(s, 500)) };
}

// Never return notes, send instructions or raw provider errors.
function result(value) {
  checkKeys(value, ['ok', 'speak', 'reply', 'notes']);
  if (typeof value.ok !== 'boolean' || typeof value.speak !== 'boolean' ||
      typeof value.reply !== 'string' || !Array.isArray(value.notes)) throw new TypeError('Invalid review');
  if (!value.ok) return { state: 'unavailable' };
  if (!value.speak) return { state: 'declined' };
  return { state: 'draft', reply: text(value.reply, 2000) };
}

// Only trusted host code can supply these callbacks. No provider runs on install.
export async function consult(args, { authorize, ask }) {
  const packet = request(args);
  Object.freeze(packet.context);
  Object.freeze(packet);
  if (typeof authorize !== 'function' || typeof ask !== 'function') throw new TypeError('Missing host callbacks');
  if (await authorize('submit', packet) !== true) return { state: 'blocked' };
  let review;
  try { review = result(await ask(packet)); }
  catch { return { state: 'unavailable' }; }
  if (await authorize('return', packet) !== true) return { state: 'blocked' };
  return review;
}

export function apply(ctx) {
  ctx.tools.register({
    name: 'second_role_request',
    description: 'Prepare a reviewer question using only approved excerpts. Returns JSON for the host. No model call, sharing or delivery.',
    parameters: { type: 'object', additionalProperties: false,
      required: ['question', 'context'], properties: {
        question: { type: 'string', minLength: 1, maxLength: 600 },
        context: { type: 'array', maxItems: 4, items: { type: 'string', minLength: 1, maxLength: 500 } }
      } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args) { return JSON.stringify(request(args)); }
  });
}
