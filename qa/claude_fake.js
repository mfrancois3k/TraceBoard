/* Stands in for the Claude of a shared page. __fake.use: ok, null, slow or never; __fake.plan: what each call does, in order. __asks keeps every call as it was sent. */
(() => {
  const F = window.__fake = Object.assign({ use: 'ok', wait: 1500, tools: true, plan: [], every: 40 }, window.__fakeWant || {}), asks = window.__asks = [], rest = ms => new Promise(r => setTimeout(r, ms));
  const sample = async (input, o = {}) => {
    const job = F.plan.shift() || { text: 'Fine.' }, a = { input: JSON.parse(JSON.stringify(input)), tier: o.modelTier, cache: o.cache, tools: (o.tools || []).map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })), results: [], stopped: false }; asks.push(a);
    let text = ''; const dead = () => { if (o.signal?.aborted) { a.stopped = true; throw { code: 'cancelled', message: 'stopped', ...(text ? { text } : {}) }; } }, say = async t => { for (const w of t.match(/\s*\S+/g) || []) { await rest(F.every); dead(); text += w; o.onText?.({ text, delta: w }); } };
    dead(); if (job.hang) while (true) { await rest(20); dead(); }
    if (job.before) await say(job.before);
    for (const [name, q] of job.tools || []) { const t = o.tools.find(t => t.name === name); let out; const t0 = performance.now(), it = Promise.resolve().then(() => t.execute(q, { signal: o.signal })).then(v => ({ v }), e => ({ e: 'Error: ' + e.message })); out = await it; a.results.push({ name, q, out: out.e || JSON.parse(JSON.stringify(out.v)), ms: Math.round(performance.now() - t0) }); dead(); if (text) text += '\n\n'; }
    if (job.text) await say(typeof job.text === 'function' ? job.text(a.results) : job.text); if (job.error) throw { ...job.error, message: 'developer words', ...(text && job.error.code !== 'refused' ? { text } : {}) };
    return { text, truncated: !!job.cut, modelTierApplied: o.modelTier };
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, ...(F.tools ? { tools: { maxCount: 16 } } : {}) });
  window.claude = { use: async n => { if (F.use === 'never') return new Promise(() => {}); if (F.use === 'slow') await rest(F.wait); return n === 'sample' && F.use !== 'null' ? sample : null; } };
})();
