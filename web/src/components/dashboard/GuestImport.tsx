'use client';

// Import a guest list from any spreadsheet. The couple uploads a file, we
// guess what each column holds, they check the guesses and a preview of the
// invitations, then import. A sample sheet is offered, never required.

import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select } from '@/components/dashboard/ui';
import { authedFetch } from '@/lib/authedFetch';
import {
    ROLE_LABELS,
    buildInvitations,
    downloadCSV,
    guessColumns,
    readSpreadsheet,
    templateRows,
    type ColumnRole,
    type ImportEvent,
} from '@/lib/guestImport';

// Rows of sample cells sent for column matching.
const SAMPLE_ROWS = 3;

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    weddingEvents: (ImportEvent & { group?: string })[];
    onImported: () => Promise<unknown> | void;
}

export default function GuestImport({ open, onOpenChange, weddingEvents, onImported }: Props) {
    const fileInput = useRef<HTMLInputElement>(null);
    const [fileName, setFileName] = useState('');
    const [headers, setHeaders] = useState<string[]>([]);
    const [rows, setRows] = useState<string[][]>([]);
    const [roles, setRoles] = useState<ColumnRole[]>([]);
    const [reading, setReading] = useState(false);
    const [importing, setImporting] = useState(false);
    const [error, setError] = useState('');
    // Smarter matches from the backend (Claude's small model), when it's set up.
    const [matching, setMatching] = useState(false);
    const matchRun = useRef(0);
    const touched = useRef(false);

    const mapping = headers.length > 0;
    const invitations = useMemo(() => (mapping ? buildInvitations(rows, roles, weddingEvents) : []), [mapping, rows, roles, weddingEvents]);
    const people = invitations.reduce((n, i) => n + i.members.length, 0);
    const hasNames = roles.some((r) => r === 'name' || r === 'first' || r === 'last' || r === 'members' || r === 'household');

    const reset = () => {
        matchRun.current++;
        touched.current = false;
        setMatching(false);
        setFileName('');
        setHeaders([]);
        setRows([]);
        setRoles([]);
        setError('');
    };

    const close = (next: boolean) => {
        if (!next) reset();
        onOpenChange(next);
    };

    const readFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setReading(true);
        setError('');
        try {
            const all = await readSpreadsheet(file);
            if (all.length < 2) throw new Error('This file has no guests in it. The first row should be the column names, with one row per guest below.');
            const width = Math.max(...all.map((r) => r.length));
            const head = Array.from({ length: width }, (_, i) => all[0][i] || `Column ${i + 1}`);
            const body = all.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] || ''));
            setFileName(file.name);
            setHeaders(head);
            setRows(body);
            const guess = guessColumns(head, body, weddingEvents);
            setRoles(guess);
            touched.current = false;
            void smartMatch(head, body, guess);
        } catch (err) {
            setError(err instanceof Error ? err.message : "We couldn't read that file.");
        }
        setReading(false);
    };

    // Sends only the headings and the first few rows' cells, never the whole
    // list. Keeps the heading-based guesses if this is off, fails, or the
    // couple has already changed a match.
    const smartMatch = async (head: string[], body: string[][], guess: ColumnRole[]) => {
        const run = ++matchRun.current;
        setMatching(true);
        try {
            const samples = body.filter((r) => r.some(Boolean)).slice(0, SAMPLE_ROWS);
            const res = await authedFetch('/api/rsvp/import-columns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ headers: head, samples, events: weddingEvents.map((e) => ({ id: e.id, name: e.name })) }),
            });
            const data = await res.json().catch(() => ({}));
            if (run !== matchRun.current || touched.current || !res.ok || !Array.isArray(data.roles)) return;
            const known = (r: unknown): r is ColumnRole =>
                typeof r === 'string' && (r in ROLE_LABELS || weddingEvents.some((e) => r === `event:${e.id}`));
            const smart: (ColumnRole | null)[] = head.map((_, i) => (known(data.roles[i]) ? data.roles[i] : null));
            const taken = new Set(smart.filter((r) => r && r !== 'ignore' && !r.startsWith('event:')));
            setRoles(smart.map((r, i) => r ?? (taken.has(guess[i]) ? 'ignore' : guess[i])));
        } catch {
            // Keep the heading-based guesses.
        } finally {
            if (run === matchRun.current) setMatching(false);
        }
    };

    const runImport = async () => {
        if (invitations.length === 0) return;
        setImporting(true);
        try {
            const res = await authedFetch('/api/rsvp/guests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // The file's name tags this import, so it can be removed as a whole.
                body: JSON.stringify({ guests: invitations, importName: fileName }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            const added = (data.guests || []).length;
            toast.success(`Imported ${added} invitation${added === 1 ? '' : 's'}`);
            await onImported();
            close(false);
        } catch (err) {
            console.error('Import failed:', err);
            setError("The import didn't work. Please try again.");
        }
        setImporting(false);
    };

    const sample = (i: number) =>
        rows
            .map((r) => r[i])
            .filter(Boolean)
            .slice(0, 2)
            .join(', ');

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Import your guest list</DialogTitle>
                    <DialogDescription>
                        {mapping
                            ? matching
                                ? `Matching the columns in ${fileName}…`
                                : `We matched the columns in ${fileName}. Check each one, then import.`
                            : 'Upload the list you already have, from Excel, Google Sheets or Numbers. Any column layout works.'}
                    </DialogDescription>
                </DialogHeader>

                <input ref={fileInput} type="file" accept=".csv,.tsv,.txt,.xlsx" className="sr-only" onChange={readFile} />

                {!mapping && (
                    <div className="space-y-5 text-sm">
                        <button
                            type="button"
                            onClick={() => fileInput.current?.click()}
                            disabled={reading}
                            className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition hover:border-brand hover:bg-brand-soft/40 disabled:opacity-60"
                        >
                            <FileSpreadsheet className="text-brand" size={28} />
                            <span className="font-medium text-foreground">{reading ? 'Reading…' : 'Choose a spreadsheet'}</span>
                            <span className="text-muted-foreground">.xlsx or .csv · one row per guest or per household</span>
                        </button>

                        <div className="space-y-2 text-muted-foreground">
                            <p>
                                <span className="font-medium text-foreground">Google Sheets:</span> File &rarr; Download &rarr; Microsoft Excel (.xlsx).
                            </p>
                            <p>
                                <span className="font-medium text-foreground">Numbers:</span> File &rarr; Export To &rarr; Excel.
                            </p>
                            <p>
                                Guests who live together can share a <span className="text-foreground">Household</span> column; they&rsquo;ll get one
                                invitation. A column named after an event, marked with an x, says who&rsquo;s invited to it.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3">
                            <span className="text-muted-foreground">Starting from scratch? Our sample sheet is one way to lay it out.</span>
                            <Button variant="outline" size="sm" onClick={() => downloadCSV('guest-list-sample.csv', templateRows(weddingEvents))}>
                                <Download /> Sample sheet
                            </Button>
                        </div>
                    </div>
                )}

                {mapping && (
                    <div className="space-y-5 text-sm">
                        <div className="overflow-hidden rounded-xl border">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="border-b bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                                        <th className="px-3 py-2 font-medium">Your column</th>
                                        <th className="px-3 py-2 font-medium">Holds</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {headers.map((h, i) => (
                                        <tr key={i}>
                                            <td className="px-3 py-2 align-top">
                                                <p className="font-medium text-foreground">{h}</p>
                                                <p className="truncate text-xs text-muted-foreground" title={sample(i)}>
                                                    {sample(i) || 'empty'}
                                                </p>
                                            </td>
                                            <td className="w-1/2 px-3 py-2">
                                                <Select
                                                    aria-label={`What ${h} holds`}
                                                    value={roles[i]}
                                                    onChange={(e) => {
                                                        touched.current = true;
                                                        setRoles((prev) => prev.map((r, n) => (n === i ? (e.target.value as ColumnRole) : r)));
                                                    }}
                                                >
                                                    {Object.entries(ROLE_LABELS).map(([value, label]) => (
                                                        <option key={value} value={value}>
                                                            {label}
                                                        </option>
                                                    ))}
                                                    {weddingEvents.length > 0 && (
                                                        <optgroup label="Invited to (x or yes)">
                                                            {weddingEvents.map((ev) => (
                                                                <option key={ev.id} value={`event:${ev.id}`}>
                                                                    {ev.group ? `${ev.name} (${ev.group})` : ev.name}
                                                                </option>
                                                            ))}
                                                        </optgroup>
                                                    )}
                                                </Select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {!hasNames ? (
                            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive">
                                Pick the column with your guests&rsquo; names.
                            </p>
                        ) : (
                            <div>
                                <p className="font-medium text-foreground">
                                    {invitations.length} invitation{invitations.length === 1 ? '' : 's'} · {people} {people === 1 ? 'person' : 'people'}
                                </p>
                                <ul className="mt-2 divide-y rounded-xl border">
                                    {invitations.slice(0, 5).map((inv, i) => (
                                        <li key={i} className="px-3 py-2">
                                            <p className="text-foreground">{inv.name || inv.members.join(', ')}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {inv.name && inv.members.length > 1 ? `${inv.members.join(', ')} · ` : ''}
                                                {inv.plusOnes ? `+${inv.plusOnes} · ` : ''}
                                                {inv.invitedEvents.length === weddingEvents.length
                                                    ? 'All events'
                                                    : inv.invitedEvents.map((id) => weddingEvents.find((e) => e.id === id)?.name).join(', ')}
                                                {inv.email ? ` · ${inv.email}` : ''}
                                            </p>
                                        </li>
                                    ))}
                                    {invitations.length > 5 && <li className="px-3 py-2 text-xs text-muted-foreground">and {invitations.length - 5} more</li>}
                                </ul>
                                <p className="mt-2 text-xs text-muted-foreground">Importing adds these to your list. Guests already on it stay as they are.</p>
                            </div>
                        )}
                    </div>
                )}

                {error && (
                    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                        {error}
                    </p>
                )}

                <DialogFooter className="gap-2">
                    {mapping ? (
                        <>
                            <Button variant="outline" onClick={reset} disabled={importing}>
                                Choose another file
                            </Button>
                            <Button onClick={runImport} disabled={importing || !hasNames || invitations.length === 0}>
                                <Upload /> {importing ? 'Importing…' : `Import ${invitations.length} invitation${invitations.length === 1 ? '' : 's'}`}
                            </Button>
                        </>
                    ) : (
                        <Button variant="outline" onClick={() => close(false)}>
                            Cancel
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
