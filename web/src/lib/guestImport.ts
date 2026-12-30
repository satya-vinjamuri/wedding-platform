// Guest list import: read a spreadsheet (CSV, TSV or Excel .xlsx), guess
// what each column holds, and turn the rows into invitations. The couple
// checks the guesses before anything is imported (see GuestImport.tsx).

// ---------- reading files ----------

// Splits CSV (or TSV) text into rows of fields. Handles quoted fields (with
// delimiters, quotes and line breaks inside), Windows line endings and the
// byte-order mark Excel adds to "CSV UTF-8" files.
export function parseCSVRows(text: string, delimiter = ','): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    const src = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (quoted) {
            if (c === '"' && src[i + 1] === '"') {
                field += '"';
                i++;
            } else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === delimiter) {
            row.push(field);
            field = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && src[i + 1] === '\n') i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else field += c;
    }
    if (field !== '' || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows.map((r) => r.map((f) => f.trim())).filter((r) => r.some((f) => f));
}

// Unzips one entry of a zip file (an .xlsx is a zip of XML files) with the
// browser's own DecompressionStream, so no spreadsheet library is needed.
async function unzipEntry(buf: ArrayBuffer, wanted: string): Promise<string | null> {
    const view = new DataView(buf);
    // End of central directory: last 22+ bytes, signature 0x06054b50.
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0) return null;
    const count = view.getUint16(eocd + 10, true);
    let p = view.getUint32(eocd + 16, true);
    const decoder = new TextDecoder();
    for (let n = 0; n < count; n++) {
        if (view.getUint32(p, true) !== 0x02014b50) return null;
        const method = view.getUint16(p + 10, true);
        const compSize = view.getUint32(p + 20, true);
        const nameLen = view.getUint16(p + 28, true);
        const extraLen = view.getUint16(p + 30, true);
        const commentLen = view.getUint16(p + 32, true);
        const local = view.getUint32(p + 42, true);
        const name = decoder.decode(new Uint8Array(buf, p + 46, nameLen));
        if (name === wanted) {
            const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
            const data = new Uint8Array(buf, start, compSize);
            if (method === 0) return decoder.decode(data);
            if (method !== 8) return null;
            const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            return await new Response(stream).text();
        }
        p += 46 + nameLen + extraLen + commentLen;
    }
    return null;
}

const colIndex = (ref: string) => {
    const letters = (ref.match(/^[A-Z]+/) || [''])[0];
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
};

// The first sheet of an Excel workbook, as rows of text.
async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
    const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
    const workbook = await unzipEntry(buf, 'xl/workbook.xml');
    const rels = await unzipEntry(buf, 'xl/_rels/workbook.xml.rels');
    let sheetPath = 'xl/worksheets/sheet1.xml';
    if (workbook && rels) {
        const first = xml(workbook).getElementsByTagName('sheet')[0];
        const rid = first?.getAttribute('r:id') || first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        const target = Array.from(xml(rels).getElementsByTagName('Relationship')).find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
        if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    }
    const sheet = await unzipEntry(buf, sheetPath);
    if (!sheet) throw new Error('No sheet found in this workbook.');
    const sharedXml = await unzipEntry(buf, 'xl/sharedStrings.xml');
    const shared = sharedXml
        ? Array.from(xml(sharedXml).getElementsByTagName('si')).map((si) =>
              Array.from(si.getElementsByTagName('t'))
                  .map((t) => t.textContent || '')
                  .join('')
          )
        : [];

    const rows: string[][] = [];
    Array.from(xml(sheet).getElementsByTagName('row')).forEach((rowEl) => {
        const row: string[] = [];
        Array.from(rowEl.getElementsByTagName('c')).forEach((c, i) => {
            const ref = c.getAttribute('r');
            const idx = ref ? colIndex(ref) : i;
            const type = c.getAttribute('t');
            let value = '';
            if (type === 'inlineStr') {
                value = Array.from(c.getElementsByTagName('t'))
                    .map((t) => t.textContent || '')
                    .join('');
            } else {
                const v = c.getElementsByTagName('v')[0]?.textContent || '';
                value = type === 's' ? shared[Number(v)] || '' : v;
            }
            row[idx] = value.trim();
        });
        rows.push(Array.from(row, (v) => v || ''));
    });
    return rows.filter((r) => r.some((f) => f));
}

/** Rows of text from a CSV, TSV or .xlsx file. */
export async function readSpreadsheet(file: File): Promise<string[][]> {
    const name = file.name.toLowerCase();
    if (name.endsWith('.xlsx')) return readXlsx(await file.arrayBuffer());
    if (name.endsWith('.xls') || name.endsWith('.numbers') || name.endsWith('.ods')) {
        throw new Error('Save this file as .xlsx or .csv first, then import it.');
    }
    const text = await file.text();
    const firstLine = text.split(/\r?\n/, 1)[0] || '';
    const delimiter = name.endsWith('.tsv') || (firstLine.includes('\t') && !firstLine.includes(',')) ? '\t' : ',';
    return parseCSVRows(text, delimiter);
}

/** Saves rows as a CSV that Excel and Google Sheets both open cleanly. */
export function downloadCSV(filename: string, rows: string[][]) {
    const escape = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + rows.map((r) => r.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

// ---------- what each column holds ----------

export type ColumnRole =
    | 'ignore'
    | 'name' // a person's full name, or the name on the invitation
    | 'first'
    | 'last'
    | 'members' // several names in one cell: "Jordan & Sam Rivera"
    | 'household' // rows with the same value are one invitation
    | 'phone'
    | 'email'
    | 'plusOnes'
    | 'partySize'
    | 'events' // event names in one cell, separated by | , ;
    | `event:${string}`; // yes / x in this column = invited to that event

export interface ImportEvent {
    id: string;
    name: string;
}

export const ROLE_LABELS: Record<string, string> = {
    ignore: "Don't import",
    name: 'Full name',
    first: 'First name',
    last: 'Last name',
    members: 'Names on the invitation (several)',
    household: 'Household / group',
    phone: 'Phone',
    email: 'Email',
    plusOnes: 'Plus-ones allowed',
    partySize: 'Party size (total seats)',
    events: 'Events (list)',
};

const key = (h: string) => (h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const HEADER_RULES: [Exclude<ColumnRole, `event:${string}`>, string[]][] = [
    ['first', ['firstname', 'first', 'givenname', 'fname', 'forename']],
    ['last', ['lastname', 'last', 'surname', 'familyname', 'lname']],
    ['members', ['householdmembers', 'members', 'names', 'people', 'guestnames', 'whosinvited', 'invitees']],
    ['household', ['household', 'householdname', 'group', 'groupname', 'party', 'partyname', 'family', 'familyname', 'invitation', 'invitationname', 'addressedto', 'envelopename']],
    ['name', ['name', 'fullname', 'guestname', 'guest', 'invitee', 'primaryguest', 'contact', 'contactname']],
    ['phone', ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'cell', 'cellphone', 'tel', 'telephone', 'contactnumber', 'phoneno']],
    ['email', ['email', 'emailaddress', 'mail', 'emailid']],
    ['plusOnes', ['plusone', 'plusones', 'plus1', 'plusoneallowed', 'extraguests', 'guestallowed', 'bringaguest']],
    ['partySize', ['allowedguests', 'partysize', 'seats', 'count', 'numberofguests', 'guestcount', 'size', 'headcount', 'totalguests', 'guests', 'numguests', 'noofguests']],
    ['events', ['invitedevents', 'events', 'invitedto', 'eventsinvited']],
];

/**
 * A best guess at each column's role from its heading and contents. One role
 * per column; columns named after an event mark who's invited to it.
 */
export function guessColumns(headers: string[], rows: string[][], events: ImportEvent[]): ColumnRole[] {
    // "familyname" means a surname, but "family" alone a household. Headings
    // are checked in rule order, so the more specific roles come first.
    const used = new Set<string>();
    const valuesOf = (i: number) => rows.map((r) => (r[i] || '').trim()).filter(Boolean).slice(0, 30);
    const share = (values: string[], test: (v: string) => boolean) => (values.length ? values.filter(test).length / values.length : 0);
    const looksLikeName = (v: string) => /^[\p{L}][\p{L} .'\-&,+/]*$/u.test(v) && /\p{L}{2}/u.test(v);
    const looksLikeCount = (v: string) => /^\d{1,2}$/.test(v) || TRUTHY.test(v) || /^(no|n|false|0|-)$/i.test(v);

    const roles: ColumnRole[] = headers.map((h, i) => {
        const k = key(h);
        const event = events.find((e) => key(e.name) === k && k);
        if (event) return `event:${event.id}` as ColumnRole;
        const values = valuesOf(i);
        for (const [role, keys] of HEADER_RULES) {
            if (!keys.includes(k) || used.has(role)) continue;
            // Count columns must hold counts: a "Guests" column of names is names.
            if ((role === 'partySize' || role === 'plusOnes') && values.length && share(values, looksLikeCount) < 0.6) {
                if (share(values, looksLikeName) >= 0.6 && !used.has('members')) {
                    used.add('members');
                    return 'members';
                }
                continue;
            }
            used.add(role);
            return role;
        }
        return 'ignore';
    });

    // Contents: a column of addresses is email; of 7+ digit numbers, phone.
    headers.forEach((_, i) => {
        if (roles[i] !== 'ignore') return;
        const values = valuesOf(i);
        if (values.length === 0) return;
        if (!used.has('email') && share(values, (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) > 0.6) {
            roles[i] = 'email';
            used.add('email');
        } else if (!used.has('phone') && share(values, (v) => v.replace(/\D/g, '').length >= 7 && /^[\d\s()+.\-]+$/.test(v)) > 0.6) {
            roles[i] = 'phone';
            used.add('phone');
        }
    });

    // No name column found: the leftmost column that reads like names.
    const hasName = roles.some((r) => r === 'name' || r === 'first' || r === 'members' || r === 'household');
    if (!hasName) {
        const i = roles.findIndex((r, n) => r === 'ignore' && share(valuesOf(n), looksLikeName) >= 0.6);
        if (i >= 0) roles[i] = 'name';
    }
    return roles;
}

// ---------- rows to invitations ----------

export interface ImportedInvitation {
    name: string;
    members: string[];
    plusOnes: number;
    phone: string;
    email: string;
    invitedEvents: string[];
}

const TRUTHY = /^(x|y|yes|true|1|✓|✔|✅|invited|inv|attending|declined)$/i;

// "Jordan & Sam Rivera" -> ["Jordan Rivera", "Sam Rivera"];
// "Ann Smith, Bob Jones and Kim Lee" -> three names.
export function splitNames(cell: string): string[] {
    const parts = (cell || '')
        .split(/\s*(?:&|\+|,|;|\||\/|\band\b)\s*/i)
        .map((p) => p.trim())
        .filter(Boolean);
    if (parts.length < 2) return parts;
    const last = parts[parts.length - 1].split(/\s+/);
    // Leading first names only ("Jordan & Sam Rivera") share the last surname.
    if (last.length > 1 && parts.slice(0, -1).every((p) => !/\s/.test(p))) {
        const surname = last[last.length - 1];
        return [...parts.slice(0, -1).map((p) => `${p} ${surname}`), parts[parts.length - 1]];
    }
    return parts;
}

function plusOneValue(cell: string): number {
    const v = (cell || '').trim();
    if (!v) return 0;
    if (/^\d+$/.test(v)) return Math.min(20, parseInt(v, 10));
    return TRUTHY.test(v) || /^(plus ?one|\+1)$/i.test(v) ? 1 : 0;
}

/**
 * Turns rows into invitations using the confirmed column roles. Rows that
 * share a household value become one invitation; otherwise each row is one.
 */
export function buildInvitations(rows: string[][], roles: ColumnRole[], events: ImportEvent[]): ImportedInvitation[] {
    const col = (role: ColumnRole) => roles.indexOf(role);
    const eventCols = roles
        .map((r, i) => (r.startsWith('event:') ? { i, id: r.slice(6) } : null))
        .filter((x): x is { i: number; id: string } => !!x);
    const idFor = (n: string) => {
        const k = key(n);
        return events.find((e) => key(e.name) === k || e.id === n)?.id;
    };

    const groups = new Map<string, string[][]>();
    const hh = col('household');
    rows.forEach((row, n) => {
        const g = hh >= 0 ? (row[hh] || '').trim().toLowerCase() : '';
        const k = g || `#row${n}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push(row);
    });

    const out: ImportedInvitation[] = [];
    groups.forEach((group) => {
        const cell = (row: string[], role: ColumnRole) => {
            const i = col(role);
            return i >= 0 ? (row[i] || '').trim() : '';
        };
        const first = (role: ColumnRole) => group.map((r) => cell(r, role)).find(Boolean) || '';

        const members: string[] = [];
        group.forEach((row) => {
            const full = cell(row, 'name') || [cell(row, 'first'), cell(row, 'last')].filter(Boolean).join(' ');
            const several = splitNames(cell(row, 'members'));
            // A household column with per-person rows: each row is one person.
            if (several.length) members.push(...several);
            else if (full) members.push(full);
        });
        const unique = members.filter((m, i) => members.findIndex((x) => x.toLowerCase() === m.toLowerCase()) === i);

        const householdLabel = first('household');
        // With no household column, a single "name" cell like "Jordan & Sam
        // Rivera" stays as the invitation name and its one person.
        const name = householdLabel || (unique.length === 1 ? unique[0] : '');
        if (!name && unique.length === 0) return;

        let plusOnes = Math.max(0, ...group.map((r) => plusOneValue(cell(r, 'plusOnes'))));
        const size = parseInt(first('partySize'), 10);
        const people = Math.max(1, unique.length);
        if (Number.isFinite(size) && size > people) plusOnes = Math.max(plusOnes, size - people);

        const invited = new Set<string>();
        group.forEach((row) => {
            eventCols.forEach(({ i, id }) => {
                if (TRUTHY.test((row[i] || '').trim())) invited.add(id);
            });
            cell(row, 'events')
                .split(/[|;,]/)
                .map((e) => idFor(e.trim()))
                .forEach((id) => id && invited.add(id));
        });

        out.push({
            name,
            members: unique.length ? unique : [name],
            plusOnes: Math.min(20, plusOnes),
            phone: first('phone'),
            email: first('email'),
            // Nothing marked: invited to everything.
            invitedEvents: invited.size ? [...invited] : events.map((e) => e.id),
        });
    });
    return out;
}

/** A sample sheet the couple can start from: one row per person, grouped by household. */
export function templateRows(events: ImportEvent[]): string[][] {
    const names = events.map((e) => e.name).filter(Boolean);
    const mark = (pattern: boolean[]) => names.map((_, i) => (pattern[i % pattern.length] ? 'x' : ''));
    return [
        ['Household', 'First name', 'Last name', 'Email', 'Phone', 'Plus-ones', ...names],
        ['The Riveras', 'Jordan', 'Rivera', 'jordan@example.com', '(555) 123-4567', '', ...mark([true])],
        ['The Riveras', 'Sam', 'Rivera', '', '', '', ...mark([true])],
        ['Taylor Kim', 'Taylor', 'Kim', 'taylor@example.com', '555-987-6543', '1', ...mark([true, false])],
    ];
}
