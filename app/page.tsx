import AuthGate from "@/components/AuthGate";
import DukaanApp from "@/components/DukaanApp";
import SwRegister from "@/components/SwRegister";

export default function HomePage() {
  return (
    <AuthGate>
      <DukaanApp />
      <SwRegister />
    </AuthGate>
  );
}
