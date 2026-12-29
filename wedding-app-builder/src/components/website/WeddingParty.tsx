/* eslint-disable @next/next/no-img-element -- photos are Firebase Storage URLs, not optimizable static assets */
import { PartyMember } from "@/types/FormState";
import { PartySide, initials, isFamilyRole, namedMembers, sideLabel, sortByRole } from "@/lib/weddingParty";

type SiteMember = Pick<PartyMember, "name" | "role" | "relation"> & { imageUrl?: string | null };

type Props = {
    brideName?: string;
    groomName?: string;
    weddingParty?: { bride?: SiteMember[]; groom?: SiteMember[] };
};

function MemberCard({ member }: { member: SiteMember }) {
    return (
        <figure className="group">
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-gradient-to-br from-rose-100 via-stone-100 to-amber-50 ring-1 ring-black/5 shadow-sm">
                {member.imageUrl ? (
                    <img
                        src={member.imageUrl}
                        alt={member.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                ) : (
                    <div className="flex h-full w-full items-center justify-center">
                        <span className="font-serif text-4xl text-rose-900/40">{initials(member.name)}</span>
                    </div>
                )}
            </div>
            <figcaption className="mt-3 text-center">
                <p className="font-serif text-lg leading-tight text-stone-900">{member.name}</p>
                {member.role && (
                    <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-rose-700">{member.role}</p>
                )}
                {member.relation && <p className="mt-1 text-sm text-stone-500">{member.relation}</p>}
            </figcaption>
        </figure>
    );
}

function Group({ title, sides }: { title: string; sides: { label: string; members: SiteMember[] }[] }) {
    const shown = sides.filter((s) => s.members.length > 0);
    if (shown.length === 0) return null;

    return (
        <section className="space-y-8">
            <div className="flex items-center gap-4">
                <span className="h-px flex-1 bg-stone-300" />
                <h3 className="font-serif text-2xl text-stone-800">{title}</h3>
                <span className="h-px flex-1 bg-stone-300" />
            </div>
            <div className={`grid gap-10 ${shown.length > 1 ? "md:grid-cols-2" : ""}`}>
                {shown.map((side) => (
                    <div key={side.label} className="space-y-5">
                        <p className="text-center text-xs font-semibold uppercase tracking-[0.25em] text-stone-500">
                            {side.label}
                        </p>
                        {/* Flex-wrap rather than grid so an odd last card sits centred. */}
                        <div className="flex flex-wrap justify-center gap-x-5 gap-y-8">
                            {side.members.map((m, i) => (
                                <div
                                    key={`${m.name}-${i}`}
                                    className={`w-[calc(50%-0.625rem)] ${shown.length === 1 ? "sm:w-[calc(33.333%-0.84rem)] lg:w-[calc(25%-0.94rem)]" : ""}`}
                                >
                                    <MemberCard member={m} />
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

export default function WeddingParty({ brideName, groomName, weddingParty }: Props) {
    const sides: PartySide[] = ["bride", "groom"];
    const bySide = sides.map((side) => ({
        side,
        label: sideLabel(side, brideName, groomName),
        members: sortByRole(namedMembers(weddingParty?.[side])),
    }));

    const attendants = bySide.map((s) => ({ label: s.label, members: s.members.filter((m) => !isFamilyRole(m.role)) }));
    const family = bySide.map((s) => ({ label: s.label, members: s.members.filter((m) => isFamilyRole(m.role)) }));
    const isEmpty = bySide.every((s) => s.members.length === 0);

    return (
        <div className="mx-auto max-w-4xl px-2 py-6 sm:px-4">
            <header className="mb-12 text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-rose-700">The people beside us</p>
                <h2 className="mt-3 font-serif text-4xl text-stone-900 sm:text-5xl">Wedding Party</h2>
            </header>

            {isEmpty ? (
                <p className="text-center text-stone-500">Our wedding party will be announced soon.</p>
            ) : (
                <div className="space-y-16">
                    <Group title="Attendants" sides={attendants} />
                    <Group title="Family" sides={family} />
                </div>
            )}
        </div>
    );
}
