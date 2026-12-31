'use client';

// Confirms before invitations come off the guest list: the ones the couple
// chose, or all of them. Nothing is removed until they press the red button.

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { GuestRecord } from '@/lib/rsvpTypes';

export interface RemoveRequest {
    all: boolean;
    guests: GuestRecord[];
}

interface Props {
    request: RemoveRequest | null;
    onCancel: () => void;
    onConfirm: (request: RemoveRequest) => Promise<void>;
}

const plural = (n: number) => `${n} invitation${n === 1 ? '' : 's'}`;

export default function RemoveGuestsDialog({ request, onCancel, onConfirm }: Props) {
    const [removing, setRemoving] = useState(false);
    useEffect(() => setRemoving(false), [request]);

    const count = request?.guests.length ?? 0;
    const replied = request?.guests.filter((g) => g.rsvpStatus !== 'pending').length ?? 0;
    const shown = request?.guests.slice(0, 6) ?? [];

    const confirm = async () => {
        if (!request) return;
        setRemoving(true);
        try {
            await onConfirm(request);
        } finally {
            setRemoving(false);
        }
    };

    return (
        <Dialog open={!!request} onOpenChange={(open) => !open && !removing && onCancel()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{request?.all ? `Remove all ${plural(count)}?` : `Remove ${plural(count)}?`}</DialogTitle>
                    <DialogDescription>
                        {request?.all
                            ? 'Your guest list will be empty. You can import or add invitations again afterwards.'
                            : 'They come off your guest list, and guests on them can no longer RSVP.'}
                    </DialogDescription>
                </DialogHeader>

                {!request?.all && shown.length > 0 && (
                    <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border bg-muted/30 px-4 py-3 text-sm">
                        {shown.map((g) => (
                            <li key={g.id} className="truncate text-foreground">
                                {g.name}
                            </li>
                        ))}
                        {count > shown.length && <li className="text-muted-foreground">and {count - shown.length} more</li>}
                    </ul>
                )}

                <p className="text-sm text-muted-foreground">
                    {replied > 0 && (
                        <span className="font-medium text-destructive">
                            {replied === 1 ? '1 of them has' : `${replied} of them have`} already replied, and those replies will be lost.{' '}
                        </span>
                    )}
                    This can&rsquo;t be undone.
                </p>

                <DialogFooter>
                    <Button variant="outline" onClick={onCancel} disabled={removing}>
                        Cancel
                    </Button>
                    <Button variant="destructive" onClick={confirm} disabled={removing} data-testid="confirm-remove">
                        {removing ? 'Removing…' : request?.all ? `Remove all ${plural(count)}` : `Remove ${plural(count)}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
