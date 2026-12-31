import { Baby, Car, GraduationCap, HandCoins, HeartHandshake, House, Mountain, PawPrint, Plane, UtensilsCrossed, type LucideProps } from "lucide-react";

// The picture for a fund, from what it's for (FUND_PURPOSES in lib/registry).
const ICONS: Record<string, React.ComponentType<LucideProps>> = {
    honeymoon: Plane,
    home: House,
    "date-nights": UtensilsCrossed,
    adventure: Mountain,
    family: Baby,
    car: Car,
    education: GraduationCap,
    pets: PawPrint,
    charity: HeartHandshake,
};

export default function FundIcon({ purpose, ...props }: { purpose?: string } & LucideProps) {
    const Icon = (purpose && ICONS[purpose]) || HandCoins;
    return <Icon {...props} />;
}
