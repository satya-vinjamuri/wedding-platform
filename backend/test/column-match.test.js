// Guest import column matching, against a fake Claude client. No key, no calls.
const path = require('path');
const cm = require(path.join(__dirname, '..', 'lib', 'columnMatch'));

let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };

function fakeClient(answer) {
  const calls = [];
  return {
    calls,
    messages: {
      parse: async (params) => {
        calls.push(params);
        if (answer instanceof Error) throw answer;
        return typeof answer === 'function' ? answer(params) : answer;
      },
    },
  };
}
const ok = (columns) => ({ stop_reason: 'end_turn', parsed_output: { columns } });

const headers = ['Nombre', 'Apellido', 'Correo', 'Tel', 'Notes'];
const rows = Array.from({ length: 10 }, (_, n) => [`Guest${n}`, `Family${n}`, `g${n}@example.com`, `555-000-00${n}0`, 'x'.repeat(200)]);
const events = [{ id: 'ceremony1', name: 'Ceremony' }, { id: 'bad id!', name: 'Nope' }];

(async () => {
  // Off without a key: no call, page keeps its guesses.
  {
    const r = await cm.matchColumns({ headers, samples: rows, events }, { env: {} });
    check('no key: disabled', r.enabled === false && r.roles === null, r);
    check('settings default model', cm.settings({ ANTHROPIC_API_KEY: 'k' }).model === 'claude-haiku-5-5');
    check('settings model override', cm.settings({ ANTHROPIC_API_KEY: 'k', COLUMN_MATCH_MODEL: 'claude-sonnet-5-5' }).model === 'claude-sonnet-5-5');
    check('blank key is off', cm.settings({ ANTHROPIC_API_KEY: '  ' }).enabled === false);
  }

  // What is sent: headings, 3 sample rows, short cells, valid events only.
  {
    const c = fakeClient(ok([
      { index: 0, role: 'first' }, { index: 1, role: 'last' }, { index: 2, role: 'email' }, { index: 3, role: 'phone' }, { index: 4, role: 'ignore' },
    ]));
    const r = await cm.matchColumns({ headers, samples: rows, events }, { client: c });
    const p = c.calls[0];
    const prompt = p.messages[0].content;
    check('roles from the model', JSON.stringify(r.roles) === JSON.stringify(['first', 'last', 'email', 'phone', 'ignore']), r);
    check('uses Haiku by default', p.model === 'claude-haiku-5-5', p.model);
    check('low effort and structured output', p.output_config.effort === 'low' && p.output_config.format.type === 'json_schema');
    check('no thinking/temperature params', !('thinking' in p) && !('temperature' in p));
    check('only first 3 rows sent', prompt.includes('Guest2') && !prompt.includes('Guest3') && !prompt.includes('g3@example.com'));
    check('cells cut to 60 chars', !prompt.includes('x'.repeat(61)) && prompt.includes('x'.repeat(60)));
    check('valid event offered', prompt.includes('event:ceremony1'));
    check('bad event id dropped', !prompt.includes('bad id!'));
    const roleEnum = p.output_config.format.schema.properties.columns.items.properties.role.enum;
    check('schema enum lists roles and events', roleEnum.includes('household') && roleEnum.includes('event:ceremony1') && roleEnum.length === Object.keys(cm.ROLES).length + 1, roleEnum);
  }

  // Cleaning the answer.
  {
    const c = fakeClient(ok([
      { index: 0, role: 'name' }, { index: 1, role: 'name' }, { index: 2, role: 'made-up' }, { index: 9, role: 'email' },
      { index: 3, role: 'event:ceremony1' }, { index: 4, role: 'event:ceremony1' },
    ]));
    const r = await cm.matchColumns({ headers, samples: rows, events }, { client: c });
    check('repeated single-use role -> ignore', r.roles[0] === 'name' && r.roles[1] === 'ignore', r.roles);
    check('unknown role -> null (page guess kept)', r.roles[2] === null, r.roles);
    check('event roles may repeat', r.roles[3] === 'event:ceremony1' && r.roles[4] === 'event:ceremony1', r.roles);
    check('out-of-range index ignored', r.roles.length === 5, r.roles);
  }

  // Failures fall back.
  {
    const e = new Error('boom'); e.status = 529;
    const r1 = await cm.matchColumns({ headers, samples: rows }, { client: fakeClient(e) });
    check('API error -> roles null', r1.enabled === true && r1.roles === null && r1.reason === 'error', r1);
    const r2 = await cm.matchColumns({ headers, samples: rows }, { client: fakeClient({ stop_reason: 'refusal', parsed_output: null }) });
    check('refusal -> roles null', r2.roles === null && r2.reason === 'refusal', r2);
    const r3 = await cm.matchColumns({ headers, samples: rows }, { client: fakeClient({ stop_reason: 'max_tokens', parsed_output: { columns: [] } }) });
    check('cut-off answer -> roles null', r3.roles === null, r3);
    const r4 = await cm.matchColumns({ headers: [], samples: rows }, { client: fakeClient(ok([])) });
    check('no headings -> roles null', r4.roles === null, r4);
  }

  // Very wide sheets: only 40 columns go out, the rest keep the page's guess.
  {
    const wide = Array.from({ length: 45 }, (_, i) => `Col ${i}`);
    const c = fakeClient((p) => ok(JSON.parse(p.messages[0].content.split('Columns (JSON):\n')[1]).map((col) => ({ index: col.index, role: 'ignore' }))));
    const r = await cm.matchColumns({ headers: wide, samples: [] }, { client: c });
    check('wide: 40 sent, 45 returned', r.roles.length === 45 && r.roles[39] === 'ignore' && r.roles[40] === null, r.roles && r.roles.slice(38));
  }

  if (failed) { console.log(`${failed} failed`); process.exit(1); }
  console.log('All column match tests passed');
})();
