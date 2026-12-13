import { useEffect, useState } from "react";

import { restore, signOut, type User as Account } from "./auth";
import { toOrder, usePolled } from "./shipments";
import type { components } from "../../shared/api-types";
import { AuthGate } from "./screens/AuthGate";
import { DeliveryDetail } from "./screens/DeliveryDetail";
import { Kit } from "./screens/Kit";
import { Booking } from "./Booking";
import { ShipperHome } from "./screens/ShipperHome";
import { Tracking } from "./screens/Tracking";
import { Package, Route, User, Wallet } from "./ui/icons";
import { EmptyState } from "./ui/states";
import { TabBar } from "./ui/TabBar";
import { Spinner } from "./ui/states";
import { Button } from "./ui/Button";

const tabs = [
  { id: "orders", label: "Orders", icon: Package },
  { id: "route", label: "Route", icon: Route },
  { id: "earnings", label: "Earnings", icon: Wallet },
  { id: "profile", label: "Profile", icon: User },
];

type View = { name: "list" } | { name: "detail" | "tracking"; id: string };

// Visitors must sign up (or sign in) before they see anything else.
export function App() {
  const [user, setUser] = useState<Account | null>(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    void restore().then((u) => {
      setUser(u);
      setChecking(false);
    });
  }, []);

  if (checking) return <Shell>{null}</Shell>;
  if (user === null)
    return (
      <Shell>
        <AuthGate onSignedIn={setUser} />
      </Shell>
    );
  return (
    <Home
      user={user}
      onSignOut={() => {
        void signOut().then(() => {
          setUser(null);
        });
      }}
    />
  );
}

export function Home({ user, onSignOut }: { user: Account; onSignOut: () => void }) {
  const [booking, setBooking] = useState(false);
  const [tab, setTab] = useState("orders");
  const [view, setView] = useState<View>({ name: "list" });
  // Paused while booking, so closing the form re-reads the list at once.
  const { data, failed } = usePolled(booking ? null : "/api/shipments");
  const listed = data as components["schemas"]["ShipmentOut"][] | null;
  const orders = listed?.map(toOrder) ?? null;
  const open = view.name === "list" ? undefined : orders?.find((o) => o.id === view.id);

  if (booking)
    return (
      <Shell>
        <Booking
          name={user.display_name}
          close={() => {
            setBooking(false);
          }}
          show={(id) => {
            setBooking(false);
            setTab("orders");
            setView({ name: "detail", id });
          }}
        />
      </Shell>
    );
  if (window.location.hash === "#kit")
    return (
      <Shell>
        <Kit />
      </Shell>
    );

  const body = (() => {
    if (view.name === "tracking" && open)
      return (
        <Tracking
          order={open}
          onBack={() => {
            setView({ name: "detail", id: open.id });
          }}
        />
      );
    if (tab === "orders" && view.name === "detail" && open)
      return (
        <DeliveryDetail
          order={open}
          onBack={() => {
            setView({ name: "list" });
          }}
          onTrack={() => {
            setView({ name: "tracking", id: open.id });
          }}
        />
      );
    // Just booked, or just opened: the list has not arrived yet.
    if (tab === "orders" && view.name === "detail" && orders === null && !failed)
      return <Spinner />;
    if (tab === "orders" || tab === "route")
      return (
        <ShipperHome
          book={() => {
            setBooking(true);
          }}
          orders={orders}
          failed={failed}
          onOpen={(o) => {
            setTab("orders");
            setView({ name: "detail", id: o.id });
          }}
        />
      );
    if (tab === "profile")
      return (
        <section aria-label="Profile" className="space-y-4 px-6 pt-12">
          <h1 className="text-title font-bold text-fg">{user.display_name}</h1>
          <p className="text-body text-fg-muted">{user.email}</p>
          <p className="text-body text-fg-muted">
            {user.role === "delivery" ? "Driver" : "Shipper"}
            {user.carrier ? ` · ${user.carrier}` : ""}
          </p>
          <Button variant="secondary" full onClick={onSignOut}>
            Sign out
          </Button>
        </section>
      );
    return (
      <EmptyState
        icon={tab === "earnings" ? Wallet : User}
        title="Nothing here yet"
        body="This section is coming soon."
      />
    );
  })();

  return (
    <Shell>
      {body}
      {view.name === "tracking" ? null : (
        <TabBar
          tabs={tabs}
          active={tab}
          onSelect={(id) => {
            setTab(id);
            setView({ name: "list" });
          }}
        />
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto h-dvh max-w-shell overflow-hidden bg-canvas">{children}</div>
  );
}
