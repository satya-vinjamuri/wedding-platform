/* eslint-disable @next/next/no-img-element -- photos are Firebase Storage URLs, not optimizable static assets */
import { PartyMember } from "@/types/FormState";
import { PartySide, initials, isFamilyRole, namedMembers, sideLabel, sortByRole } from "@/lib/weddingParty";

type SiteMember = Pick<PartyMember, "name" | "role" | "relation"> & { imageUrl?: string | null };

type Props = {
    brideName?: string;
    groomName?: string;
    weddingParty?: { bride?: SiteMember[]; groom?: SiteMember[] };
    /** The site's typeface and divider colour; text takes the site's colour. */
    font?: string;
    lineColor?: string;
};

function MemberCard({ member, font }: { member: SiteMember; font?: string }) {
    return (
        <figure className="group">
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-gradient-to-br from-rose-100 via-stone-100 to-amber-50 shadow-sm ring-1 ring-black/5">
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
                <p className="text-xl leading-tight" style={{ fontFamily: font }}>
                    {member.name}
                </p>
                {member.role && (
                    <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] opacity-75">{member.role}</p>
                )}
                {member.relation && <p className="mt-1 text-sm opacity-60">{member.relation}</p>}
            </figcaption>
        </figure>
    );
}

function Group({ title, sides, font, lineColor }: { title: string; sides: { label: string; members: SiteMember[] }[]; font?: string; lineColor?: string }) {
    const shown = sides.filter((s) => s.members.length > 0);
    if (shown.length === 0) return null;

    return (
        <section className="space-y-8">
            <div className="flex items-center gap-4">
                <span className="h-px flex-1" style={{ backgroundColor: lineColor }} />
                <h3 className="text-2xl" style={{ fontFamily: font }}>
                    {title}
                </h3>
                <span className="h-px flex-1" style={{ backgroundColor: lineColor }} />
            </div>
            <div className={`grid gap-10 ${shown.length > 1 ? "md:grid-cols-2" : ""}`}>
                {shown.map((side) => (
                    <div key={side.label} className="space-y-5">
                        <p className="text-center text-xs font-semibold uppercase tracking-[0.25em] opacity-60">
                            {side.label}
                        </p>
                        {/* Flex-wrap rather than grid so an odd last card sits centred. */}
                        <div className="flex flex-wrap justify-center gap-x-5 gap-y-8">
                            {side.members.map((m, i) => (
                                <div
                                    key={`${m.name}-${i}`}
                                    className={`w-[calc(50%-0.625rem)] ${shown.length === 1 ? "sm:w-[calc(33.333%-0.84rem)] lg:w-[calc(25%-0.94rem)]" : ""}`}
                                >
                                    <MemberCard member={m} font={font} />
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

export default function WeddingParty({ brideName, groomName, weddingParty, font, lineColor = "rgba(0,0,0,0.15)" }: Props) {
    const sides: PartySide[] = ["bride", "groom"];
    const bySide = sides.map((side) => ({
        side,
        label: sideLabel(side, brideName, groomName),
        members: sortByRole(namedMembers(weddingParty?.[side])),
    }));

    const attendants = bySide.map((s) => ({ label: s.label, members: s.members.filter((m) => !isFamilyRole(m.role)) }));
    const family = bySide.map((s) => ({ label: s.label, members: s.members.filter((m) => isFamilyRole(m.role)) }));
    const isEmpty = bySide.every((s) => s.members.length === 0);

    if (isEmpty) return <p className="text-center opacity-70">Our wedding party will be announced soon.</p>;

    return (
        <div className="space-y-16">
            <Group title="Attendants" sides={attendants} font={font} lineColor={lineColor} />
            <Group title="Family" sides={family} font={font} lineColor={lineColor} />
        </div>
    );
}
