// Calls a running coach server and checks the daily limit end to end.
//   node scripts/smoke-server.mjs [http://127.0.0.1:8787] [limit]
const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const limit = Number(process.argv[3] ?? 3);
const deviceId = `smoke-${Date.now()}-0000-0001`;
const body = { deviceId, mode: 'mission', transcript: 'I need five slides on last month sales for my manager, who only cares about the total. We sold 420 units. No jargon, by 4 pm.', mission: 'x', resultKind: 'slides', extraSkills: [] };
const post = async (b) => {
  const r = await fetch(`${base}/coach`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof b === 'string' ? b : JSON.stringify(b) });
  return { status: r.status, json: await r.json() };
};
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failed++;
};
const health = await (await fetch(`${base}/health`)).json();
check('health', health.ok === true, `coach=${health.coach}`);
for (let i = 1; i <= limit; i++) {
  const r = await post(body);
  check(`try ${i} is scored`, r.status === 200 && r.json.ok && r.json.quota.used === i, `quota ${JSON.stringify(r.json.quota)} scores ${r.json.coach?.scores.map((s) => s.score).join('')}`);
  if (i === 1) check('every quote is a piece of the transcript', r.json.coach.scores.every((s) => s.quote === '' || s.quote === 'not said' || body.transcript.includes(s.quote)));
}
const over = await post(body);
check('one more is refused kindly', over.status === 429 && over.json.error === 'limit', over.json.message);
const q = await (await fetch(`${base}/quota?deviceId=${deviceId}`)).json();
check('quota reads back', q.quota.used === limit && q.quota.limit === limit, JSON.stringify(q.quota));
const other = await post({ ...body, deviceId: deviceId.replace('0001', '0002') });
check('another device is not affected', other.status === 200);
check('bad JSON is refused', (await post('not json')).status === 400);
check('an empty brief is refused', (await post({ ...body, transcript: ' ' })).status === 400);
check('unknown path is 404', (await fetch(`${base}/nope`)).status === 404);
process.exit(failed ? 1 : 0);
