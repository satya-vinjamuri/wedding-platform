import { PartyMember } from "@/types/FormState";
import { weddingPartyRoles } from "@/types/WeddingParty";

export type PartySide = "bride" | "groom";

const familyRoles = new Set(
    weddingPartyRoles.find((group) => group.label === "Family Roles")?.options ?? []
);

// Display order: honour attendants first, then attendants, then the little ones.
const roleOrder = weddingPartyRoles.flatMap((group) => group.options);

export function isFamilyRole(role: string): boolean {
    return familyRoles.has(role);
}

export function sortByRole<T extends Pick<PartyMember, "role">>(members: T[]): T[] {
    const rank = (role: string) => {
        const i = roleOrder.indexOf(role);
        return i === -1 ? roleOrder.length : i;
    };
    return [...members].sort((a, b) => rank(a.role) - rank(b.role));
}

// Members with at least a name; blank cards left over from the editor are hidden.
export function namedMembers<T extends Pick<PartyMember, "name">>(members: T[] | undefined): T[] {
    return (members ?? []).filter((m) => m.name?.trim());
}

export function initials(name: string): string {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? "")
        .join("");
}

export function sideLabel(side: PartySide, brideName?: string, groomName?: string): string {
    const name = (side === "bride" ? brideName : groomName)?.trim().split(/\s+/)[0];
    if (name) return `${name}'s side`;
    return side === "bride" ? "Bride's side" : "Groom's side";
}
