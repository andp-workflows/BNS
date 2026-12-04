"use client";

import { Bell, Download, Leaf, Plus, Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";

import {
  ActionBar,
  BagBar,
  Banner,
  BentoGrid,
  BillingPad,
  Button,
  Card,
  CardTitle,
  CategoryTile,
  Checkbox,
  DataTable,
  DateField,
  Dialog,
  EmptyState,
  Fab,
  FieldError,
  FileDrop,
  FilterPanel,
  FreshnessBadge,
  IconButton,
  KeyValue,
  Logo,
  MoneyField,
  PageHeader,
  PriceTag,
  ProductCard,
  QuantityStepper,
  Radio,
  SearchField,
  Section,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  StatTile,
  StatusPill,
  Switch,
  Tabs,
  TextArea,
  TextField,
  Timeline,
  Toolbar,
  useToast,
  type BillingAdapter,
  type StallLine,
} from "@bhini/ui";
import api from "@/lib/api";

/**
 * TASK-15 WP-15A: every @bhini/ui component in every state (Owner only; dev and
 * staging only — in production it needs NEXT_PUBLIC_UI_GALLERY=true). Sample
 * data below is synthetic and never sent anywhere.
 */
const demoLines: StallLine[] = [
  { productId: "p1", batchId: "b1", name: "Kumkumadi Oil", size: "30 ml", batchNumber: "KO-2611-A", category: "Oils", price: 650, remaining: 6 },
  { productId: "p1", batchId: "b2", name: "Kumkumadi Oil", size: "30 ml", batchNumber: "KO-2611-B", category: "Oils", price: 650, remaining: 2 },
  { productId: "p2", batchId: "b3", name: "Neem Soap", size: "100 g", batchNumber: "NS-2610", category: "Soaps", price: 120, remaining: 14 },
  { productId: "p3", batchId: "b4", name: "Lip Balm", size: "10 g", batchNumber: "LB-2611", category: "Balms", price: 180, remaining: 0 },
];
const demoAdapter: BillingAdapter = {
  loadStockLines: async () => demoLines,
  submitWalkIn: async () => undefined,
};

export default function UiGallery() {
  const [role, setRole] = useState<string | null>(null);
  const [seg, setSeg] = useState("all");
  const [tab, setTab] = useState("one");
  const [qty, setQty] = useState(2);
  const [sw, setSw] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [search, setSearch] = useState("");
  const [cardQty, setCardQty] = useState(0);
  const toast = useToast();
  const enabled = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_UI_GALLERY === "true";

  useEffect(() => {
    api
      .get("/users/me")
      .then((r) => setRole(r.data?.data?.role ?? ""))
      .catch(() => setRole(""));
  }, []);

  if (!enabled) return <><EmptyState title="Not available" description="The UI gallery is for development and staging." /></>;
  if (role === null) return <><Skeleton className="h-40" /></>;
  if (role !== "ADMIN") return <><EmptyState title="Not permitted" description="Owner only." /></>;

  const rows = [
    { id: "1", name: "Kumkumadi Oil 30 ml", status: "PAID", qty: 3, amount: 1950 },
    { id: "2", name: "Neem Soap 100 g", status: "PARTIAL", qty: 2, amount: 240 },
    { id: "3", name: "Lip Balm 10 g", status: "CANCELLED", qty: 1, amount: 180 },
  ];

  return (
    <>
      <PageHeader eyebrow="Design system" title="UI gallery" subtitle="Every shared component in every state. Resize the window: phone ≤ 600 px, tablet 601–1024 px, desktop ≥ 1025 px." actions={<Logo />} />

      <Section title="Buttons">
        <Toolbar label="Buttons">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button variant="quiet">Quiet</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" icon={Plus}>Small</Button>
          <Button size="lg" icon={Download}>Large</Button>
          <Button size="xl">Extra large</Button>
          <IconButton icon={Bell} label="Notifications" variant="quiet" />
          <IconButton icon={SearchIcon} label="Search" variant="secondary" />
        </Toolbar>
      </Section>

      <Section title="Status (tint + icon + word)">
        <Toolbar label="Status pills">
          {["PAID", "DELIVERED", "PENDING", "PARTIAL", "DRAFT", "CANCELLED", "EXPIRED", "DISPATCHED"].map((s) => <StatusPill key={s} status={s} />)}
          <StatusPill tone="error">Sold out</StatusPill>
          <StatusPill tone="success" size="sm">In stock</StatusPill>
        </Toolbar>
      </Section>

      <Section title="Stat tiles and cards">
        <BentoGrid cols={4}>
          <StatTile label="Pending dues" value="₹12,450" hint="8 customers" />
          <StatTile label="Units in stock" value="1,204" tone="sand" trend="Steady" hint="this week" />
          <StatTile label="Packed today" value="36" tone="leaf" />
          <StatTile label="Unaccounted lines" value="1" tone="ink" hint="Latest market" />
        </BentoGrid>
        <div className="mt-3 grid gap-3 @tablet:grid-cols-2 @desktop:grid-cols-4">
          <Card><CardTitle>White card</CardTitle><p className="text-sm text-grey-600">Default surface.</p></Card>
          <Card tone="sand" pattern="grain"><CardTitle>Sand tint</CardTitle><p className="text-sm text-grey-700">Summary panels.</p></Card>
          <Card tone="leaf" pattern="leaf"><CardTitle>Leaf tint</CardTitle><p className="text-sm text-grey-700">Info and selection.</p></Card>
          <Card tone="ink" pattern="none" lift><h3 className="text-sm font-bold">Ink card</h3><p className="text-sm text-grey-300">Hover lifts (mouse only).</p></Card>
        </div>
      </Section>

      <Section title="Inputs">
        <div className="grid gap-4 @tablet:grid-cols-2 @desktop:grid-cols-3">
          <TextField label="Customer name" placeholder="Name" />
          <TextField label="Phone" error="Phone must have 10 digits" defaultValue="98" />
          <TextField label="Disabled" disabled value="Locked" readOnly />
          <Select label="Category" defaultValue="oils"><option value="oils">Oils</option><option value="soaps">Soaps</option></Select>
          <DateField label="Expiry" />
          <MoneyField label="Amount" placeholder="0.00" />
          <TextArea label="Note" hint="Optional" />
          <div className="flex flex-col gap-1">
            <Checkbox label="Website product" defaultChecked />
            <Radio name="g" label="Cash" defaultChecked />
            <Radio name="g" label="UPI" />
            <Switch checked={sw} onChange={setSw} label="Active" />
          </div>
          <div className="flex flex-col gap-3">
            <SearchField value={search} onChange={setSearch} placeholder="Search products" />
            <QuantityStepper label="Quantity" value={qty} onChange={setQty} min={0} max={9} />
            <FieldError>Packed 2, ordered 3</FieldError>
          </div>
        </div>
        <div className="mt-4"><FileDrop accept=".csv" onFile={(f) => toast(`Picked ${f.name}`)} hint="CSV template" /></div>
      </Section>

      <Section title="Navigation pieces">
        <Tabs label="Example tabs" value={tab} onChange={setTab} tabs={[{ value: "one", label: "Orders" }, { value: "two", label: "Market" }, { value: "three", label: "History" }]} />
        <div className="mt-3"><SegmentedControl label="Expiry" value={seg} onChange={setSeg} options={[{ value: "all", label: "All" }, { value: "expired", label: "Expired" }, { value: "soon", label: "Expiring 30 days" }]} /></div>
        <Toolbar className="mt-3" label="Overlays">
          <Button variant="outline" onClick={() => setSheet(true)}>Open sheet</Button>
          <Button variant="outline" onClick={() => setDialog(true)}>Open dialog</Button>
          <Button variant="outline" onClick={() => toast("Saved. Ready for the next one.")}>Show toast</Button>
        </Toolbar>
      </Section>

      <Section title="Data">
        <DataTable caption="Sample sales" rows={rows} rowKey={(r) => r.id} columns={[
          { key: "name", header: "Product", primary: true },
          { key: "status", header: "Status", render: (r) => <StatusPill status={r.status} /> },
          { key: "qty", header: "Qty", align: "right" },
          { key: "amount", header: "Amount", align: "right", render: (r) => `₹${r.amount.toLocaleString("en-IN")}.00` },
        ]} />
        <div className="mt-3 grid gap-3 @tablet:grid-cols-2">
          <Card><KeyValue items={[{ label: "Batch", value: "KO-2611-A" }, { label: "Expiry", value: "30 Jun 2027" }, { label: "Planned", value: "120" }, { label: "Current", value: "86" }]} /></Card>
          <Card><Timeline items={[{ id: "1", title: "Packed", meta: "Staff One · 21 Nov, 10:02" }, { id: "2", title: "Dispatched", meta: "Owner · 21 Nov, 15:40", body: "Courier booked" }]} /></Card>
        </div>
        <div className="mt-3 grid gap-3 @tablet:grid-cols-2">
          <EmptyState title="No orders yet" description="Orders you create appear here." action={<Button size="sm" icon={Plus}>New order</Button>} />
          <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
        </div>
        <div className="mt-3 space-y-2">
          <Banner tone="info">No incentive value — the formula is not configured.</Banner>
          <Banner tone="success">Sale saved.</Banner>
          <Banner tone="warning" title="Only 2 available">The order can still be saved.</Banner>
          <Banner tone="error">Only 1 left in batch KO-2611-B.</Banner>
          <Banner tone="offline" title="You're offline">Changes need a connection.</Banner>
        </div>
      </Section>

      <Section title="Shop pieces">
        <div className="grid grid-cols-2 gap-3 @tablet:grid-cols-3 @desktop:grid-cols-4">
          <ProductCard name="Kumkumadi Oil" size="30 ml" price={650} mrp={720} stock={{ kind: "in" }} qty={cardQty} onQty={setCardQty} onWish={() => undefined} />
          <ProductCard name="Neem Soap" size="100 g" price={120} stock={{ kind: "low", left: 3 }} qty={0} onQty={() => undefined} pattern="grain" />
          <ProductCard name="Lip Balm" size="10 g" price={180} stock={{ kind: "out" }} qty={0} onQty={() => undefined} pattern="tri" />
          <div className="flex flex-col gap-3">
            <PriceTag price={650} mrp={720} size="lg" />
            <FreshnessBadge bestBefore="2027-06-30" />
            <div className="flex gap-3"><CategoryTile label="Oils" active icon={<Leaf className="text-leaf-700" />} /><CategoryTile label="Soaps" icon={<Leaf className="text-leaf-700" />} /></div>
          </div>
        </div>
        <div className="mt-3 grid gap-3 @tablet:grid-cols-2">
          <Card><FilterPanel applied={[{ label: "Oils", onRemove: () => undefined }]} onClear={() => undefined} groups={[{ title: "Category", content: <Checkbox label="Oils" defaultChecked /> }, { title: "Availability", content: <Checkbox label="In stock only" /> }]} /></Card>
          <div className="flex flex-col gap-3"><BagBar count={3} total={1530} onOpen={() => undefined} /><Fab>3 items <span>Charge ₹1,530</span></Fab></div>
        </div>
      </Section>

      <Section title="BillingPad (synthetic stall)">
        <BillingPad adapter={demoAdapter} marketDayId="demo" marketName="Test Venue" marketDate="Sun 22 Nov" sellerName="Staff One" />
      </Section>

      <ActionBar><Button variant="quiet">Cancel</Button><Button>Save</Button></ActionBar>

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Record movement" footer={<Button block onClick={() => setSheet(false)}>Save</Button>}>
        <div className="space-y-3"><TextField label="Quantity" /><TextArea label="Note" /></div>
      </Sheet>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="Cancel this order?" actions={<><Button variant="quiet" onClick={() => setDialog(false)}>Keep</Button><Button variant="destructive" onClick={() => setDialog(false)}>Cancel order</Button></>}>
        Stock goes back to the same batches.
      </Dialog>
    </>
  );
}
