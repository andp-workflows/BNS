"use client";
/* eslint-disable @next/next/no-img-element -- website pictures come from the API (/public/media, cached a year); next/image would need per-environment remotePatterns. */

import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Banner, Button, Icon, SegmentedControl, Select, Switch, TextArea, TextField, useToast } from "@bhini/ui";

import api from "@/lib/api";
import {
  IMAGE_TYPES,
  SaveBar,
  SectionCard,
  errorText,
  mediaUrl,
  move,
  pictureProblem,
  unwrap,
  useSectionForm,
  type Carousel,
  type FooterContent,
  type Headings,
  type Hero,
  type Saved,
  type SectionPicture,
  type Seo,
} from "./shared";

/**
 * TASK-30 §1b: the rest of what the website shows (hero, moving products, product photos, titles on Home,
 * trust boxes and footer, Google and sharing). Same rules as the other cards: own Save, unsaved-changes guard.
 */
const put = async <T,>(path: string, v: T) => unwrap<Saved<T>>(await api.put(path, v));
const small = "grid size-11 shrink-0 place-items-center rounded-[12px] text-ink hover:bg-paper disabled:opacity-30";
const mb = (n: number) => Math.round(n / 1024 / 1024);

/** Uploads one picture and gives back its id. */
async function uploadPicture(file: File, alt = "") {
  const form = new FormData();
  form.append("file", file);
  form.append("alt", alt);
  return unwrap<{ id: string }>(await api.post("/website/media", form)).id;
}

export function PickPicture({ label, busy, onFile, name }: { label: string; busy: boolean; onFile: (f: File) => void; name: string }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[12px] border border-leaf-700 px-4 text-sm font-semibold text-leaf-700 focus-within:outline focus-within:outline-2 focus-within:outline-leaf-700">
      <Icon icon={ImagePlus} size={18} /> {busy ? "Uploading…" : label}
      <input type="file" disabled={busy} accept={IMAGE_TYPES.join(",")} className="sr-only" aria-label={name} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
    </label>
  );
}

/** The pictures of a card: upload, describe, order, remove. They are saved with the card. */
export function PicturesField({ label, items, onChange, max, maxBytes, hint, captions = false }: {
  label: string; items: SectionPicture[]; onChange: (p: SectionPicture[]) => void; max: number; maxBytes: number; hint: string; captions?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function add(f: File) {
    const p = pictureProblem(f, maxBytes);
    if (p) return setError(p);
    setBusy(true);
    setError("");
    try {
      const id = await uploadPicture(f);
      if (items.some((x) => x.id === id)) setError("That picture is already here.");
      else onChange([...items, { id, alt: "", caption: "" }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const edit = (i: number, v: Partial<SectionPicture>) => onChange(items.map((x, j) => (j === i ? { ...x, ...v } : x)));
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-ink">{label}</legend>
      <p className="text-xs text-grey-600">{hint} JPG, PNG or WebP, up to {mb(maxBytes)} MB.</p>
      {error && <Banner tone="error">{error}</Banner>}
      {items.map((p, i) => (
        <div key={p.id} data-testid="section-picture" className="flex flex-wrap items-start gap-3 rounded-[14px] border border-line p-2">
          <img src={mediaUrl(p.id)} alt="" className="size-20 shrink-0 rounded-[10px] bg-paper object-cover" />
          <div className="min-w-0 flex-1 basis-52 space-y-2">
            <TextField label="What the picture shows (required)" value={p.alt} maxLength={200} placeholder="For example: soap bars drying on a wooden rack" onChange={(e) => edit(i, { alt: e.target.value })} error={p.alt.trim() ? "" : "Needed for people who cannot see the picture."} />
            {captions && <TextField label="Caption under the picture (optional)" value={p.caption} maxLength={200} placeholder="For example: Our first soap mould" onChange={(e) => edit(i, { caption: e.target.value })} />}
          </div>
          <div className="flex shrink-0">
            <button type="button" className={small} disabled={i === 0} aria-label={`Move picture ${i + 1} up`} onClick={() => onChange(move(items, i, i - 1))}><Icon icon={ArrowUp} size={18} /></button>
            <button type="button" className={small} disabled={i === items.length - 1} aria-label={`Move picture ${i + 1} down`} onClick={() => onChange(move(items, i, i + 1))}><Icon icon={ArrowDown} size={18} /></button>
            <button type="button" className={small} aria-label={`Remove picture ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Icon icon={Trash2} size={18} /></button>
          </div>
        </div>
      ))}
      {items.length < max ? <PickPicture label={items.length ? "Add another picture" : "Add a picture"} name={`${label}: add`} busy={busy} onFile={(f) => void add(f)} /> : <p className="text-xs text-grey-600">{max} pictures is the most.</p>}
    </fieldset>
  );
}
const undescribed = (p: SectionPicture[]) => p.some((x) => !x.alt.trim());

// ---------- products (for the pickers) ----------
interface ProductRow { id: string; productName: string; variantOrSize: string; sku: string; category: string | null; isActive: boolean; isWebsiteAvailable: boolean; approvalStatus: string }
function useProducts() {
  const [rows, setRows] = useState<ProductRow[]>([]);
  useEffect(() => {
    let live = true;
    api.get("/products", { params: { active: true } }).then((r) => live && setRows(unwrap<ProductRow[]>(r) ?? [])).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return rows;
}
/** One line per website product (its sizes are one product there), as the website groups them. */
function websiteProducts(rows: ProductRow[]) {
  const by = new Map<string, { id: string; name: string; ids: string[] }>();
  for (const p of rows) {
    if (!p.isWebsiteAvailable || p.approvalStatus !== "APPROVED") continue;
    const key = `${p.productName.trim().toLowerCase()}|${p.category ?? ""}`;
    const g = by.get(key);
    if (g) g.ids.push(p.id);
    else by.set(key, { id: p.id, name: p.productName.trim(), ids: [p.id] });
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Hero ----------
const PAGES: [string, string][] = [["/shop", "Shop: all products"], ["/about", "Our Story"], ["/about#founders", "Our Story: founders"], ["/about#gallery", "Our Story: gallery"], ["/contact", "Contact"], ["/?reviews=1", "Reviews"], ["/policies/faqs", "FAQs"]];
function LinkField({ label, value, onChange }: { label: string; value: string; onChange: (s: string) => void }) {
  const known = PAGES.some(([p]) => p === value);
  const ok = /^(\/(?!\/)\S*|https:\/\/\S+)$/.test(value.trim());
  return (
    <div className="space-y-2">
      <Select label={label} value={known ? value : "other"} onChange={(e) => onChange(e.target.value === "other" ? "https://" : e.target.value)}>
        {PAGES.map(([p, n]) => <option key={p} value={p}>{n}</option>)}
        <option value="other">Another link…</option>
      </Select>
      {!known && <TextField label={`${label}: the link`} value={value} maxLength={300} placeholder="https://… or /shop?cat=soaps" onChange={(e) => onChange(e.target.value)} error={ok && value !== "https://" ? "" : "Type a full link starting with https://, or a page like /shop."} />}
    </div>
  );
}
const badLink = (s: string) => !/^(\/(?!\/)\S*|https:\/\/\S{3,})$/.test(s.trim());

export function HeroCard({ value, max, maxBytes }: { value: Hero; max: number; maxBytes: number }) {
  const f = useSectionForm("hero", value);
  const v = f.form;
  const products = websiteProducts(useProducts());
  const set = (k: keyof Hero) => (e: { target: { value: string } }) => f.setForm({ ...v, [k]: e.target.value });
  const save = () => {
    if (!v.headline.trim()) return f.setError("Type a headline.");
    if (undescribed(v.images)) return f.setError("Describe every picture first.");
    if (badLink(v.link1) || badLink(v.link2)) return f.setError("Fix the marked link first.");
    void f.save((x) => put("/website/hero", x));
  };
  const picked = products.find((p) => p.ids.includes(v.productId));
  return (
    <SectionCard id="hero" title="4. Hero (the top of Home)" description="The big green box and the three small boxes next to it. The first thing a visitor sees." view="/" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={save} />}>
      <div className="grid gap-4 min-[1025px]:grid-cols-2">
        <div className="space-y-4">
          <TextField label="Small label" value={v.label} maxLength={40} onChange={set("label")} placeholder="Fresh batches every week" hint="Empty hides it." />
          <TextArea label="Headline" value={v.headline} maxLength={90} rows={2} onChange={set("headline")} placeholder={"Small-batch care,\nmade fresh in Pune."} hint="Press Enter for a new line. Two short lines look best." />
          <TextArea label="Text under the headline" value={v.text} maxLength={240} rows={3} onChange={set("text")} placeholder="Cold-process soaps, hair oils, henna and lip care." hint={`${v.text.length}/240 characters`} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-ink">Preview</p>
          <div data-testid="hero-preview" className="overflow-hidden rounded-[20px] bg-leaf-700 text-white">
            {v.images[0] && <img src={mediaUrl(v.images[0].id)} alt="" className="h-32 w-full object-cover" />}
            <div className="space-y-3 p-5">
              {v.label.trim() && <span className="inline-block rounded-full bg-leaf-200 px-3 py-1 text-xs font-bold uppercase text-leaf-700">{v.label}</span>}
              <p className="whitespace-pre-line font-display text-2xl font-extrabold leading-tight">{v.headline || "Your headline"}</p>
              {v.text.trim() && <p className="text-sm text-leaf-100">{v.text}</p>}
              <p className="flex flex-wrap gap-2 text-sm font-bold">
                {v.button1.trim() && <span className="rounded-full bg-sand-500 px-4 py-2 text-ink">{v.button1} →</span>}
                {v.button2.trim() && <span className="rounded-full border border-leaf-200 px-4 py-2">{v.button2}</span>}
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="grid gap-4 min-[601px]:grid-cols-2">
        <TextField label="Button 1: words" value={v.button1} maxLength={24} onChange={set("button1")} placeholder="Shop now" hint="Empty hides the button." />
        <LinkField label="Button 1: opens" value={v.link1} onChange={(s) => f.setForm({ ...v, link1: s })} />
        <TextField label="Button 2: words" value={v.button2} maxLength={24} onChange={set("button2")} placeholder="Our story" hint="Empty hides the button." />
        <LinkField label="Button 2: opens" value={v.link2} onChange={(s) => f.setForm({ ...v, link2: s })} />
      </div>
      <PicturesField label="Hero pictures (optional)" items={v.images} max={max} maxBytes={maxBytes} hint="One picture, or several that fade from one to the next. A wide picture works best." onChange={(images) => f.setForm({ ...v, images })} />
      <fieldset className="space-y-4 rounded-[16px] border border-line p-3">
        <legend className="px-1 text-sm font-semibold text-ink">The small boxes</legend>
        <Select label="Product in the first box" value={picked?.id ?? ""} onChange={(e) => f.setForm({ ...v, productId: e.target.value })}>
          <option value="">Automatic (Hair Oil, else the first product)</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <div className="grid gap-4 min-[601px]:grid-cols-3">
          <TextField label="Story box: small label" value={v.storyLabel} maxLength={40} onChange={set("storyLabel")} placeholder="Our story" />
          <TextArea label="Story box: text" value={v.storyTitle} maxLength={60} rows={2} onChange={set("storyTitle")} placeholder={"Made by hand,\nbatch by batch."} />
          <TextField label="Story box: link words" value={v.storyLink} maxLength={40} onChange={set("storyLink")} placeholder="Meet the founders" hint="Empty: chosen by the number of founders." />
          <TextArea label="Feature box: title" value={v.featureTitle} maxLength={60} rows={2} onChange={set("featureTitle")} placeholder={"Best-before on\nevery pack"} />
          <TextField label="Feature box: text" value={v.featureText} maxLength={90} onChange={set("featureText")} placeholder="See the batch before you buy." wrapperClassName="min-[601px]:col-span-2" />
        </div>
      </fieldset>
    </SectionCard>
  );
}

// ---------- Moving products ----------
export function CarouselCard({ value, max }: { value: Carousel; max: number }) {
  const f = useSectionForm("carousel", value);
  const v = f.form;
  const products = websiteProducts(useProducts());
  const nameOf = (id: string) => products.find((p) => p.ids.includes(id))?.name;
  const left = products.filter((p) => !p.ids.some((id) => v.productIds.includes(id)));
  const setIds = (productIds: string[]) => f.setForm({ ...v, productIds });
  return (
    <SectionCard id="carousel" title="5. Moving products on Home" description="The row of products that moves on by itself under the hero." view="/#our-products" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (v.title.trim() ? void f.save((x) => put("/website/carousel", x)) : f.setError("Type a title."))} />}>
      <Switch checked={v.enabled} onChange={(b) => f.setForm({ ...v, enabled: b })} label="Show on Home" />
      <TextField label="Title" value={v.title} maxLength={60} onChange={(e) => f.setForm({ ...v, title: e.target.value })} placeholder="Our products" />
      <Select label="Which products" value={v.pick} onChange={(e) => f.setForm({ ...v, pick: e.target.value as Carousel["pick"] })}>
        <option value="auto">Automatic: a mix, in stock first</option>
        <option value="newest">Newest first</option>
        <option value="featured">The products I pick</option>
      </Select>
      {v.pick === "featured" && (
        <div className="space-y-2">
          {v.productIds.length === 0 && <p className="text-sm text-grey-700">Nothing picked yet: the website shows the automatic mix.</p>}
          {v.productIds.map((id, i) => (
            <div key={id} data-testid="picked-product" className="flex items-center gap-2 rounded-[14px] border border-line px-3">
              <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{i + 1}. {nameOf(id) ?? (products.length ? "Not on the website now" : "…")}</span>
              <button type="button" className={small} disabled={i === 0} aria-label={`Move ${nameOf(id) ?? "product"} up`} onClick={() => setIds(move(v.productIds, i, i - 1))}><Icon icon={ArrowUp} size={18} /></button>
              <button type="button" className={small} disabled={i === v.productIds.length - 1} aria-label={`Move ${nameOf(id) ?? "product"} down`} onClick={() => setIds(move(v.productIds, i, i + 1))}><Icon icon={ArrowDown} size={18} /></button>
              <button type="button" className={small} aria-label={`Remove ${nameOf(id) ?? "product"}`} onClick={() => setIds(v.productIds.filter((x) => x !== id))}><Icon icon={Trash2} size={18} /></button>
            </div>
          ))}
          {v.productIds.length < max && (
            <Select label="Add a product" value="" onChange={(e) => e.target.value && setIds([...v.productIds, e.target.value])}>
              <option value="">Choose…</option>
              {left.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
        </div>
      )}
      <div>
        <p className="mb-1.5 text-sm font-semibold text-ink">Speed</p>
        <SegmentedControl value={v.speed} onChange={(s) => f.setForm({ ...v, speed: s })} options={[{ value: "slow", label: "Slow" }, { value: "normal", label: "Normal" }, { value: "fast", label: "Fast" }]} label="Speed of the products" />
        <p className="mt-1 text-xs text-grey-600">Normal moves on every 4 to 5 seconds. It stops while somebody points at it or touches it.</p>
      </div>
    </SectionCard>
  );
}

// ---------- Product photos ----------
interface ProductPhoto { id: string; productId: string; mediaId: string; alt: string; sortOrder: number }
const PHOTOS_MAX = 6;
const PHOTO_BYTES = 5 * 1024 * 1024;

/** The photos of one product: upload, main photo, order, delete. Each click is saved at once. */
export function ProductPhotos({ productId, name }: { productId: string; name: string }) {
  const [photos, setPhotos] = useState<ProductPhoto[] | null>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [asking, setAsking] = useState("");
  const toast = useToast();
  useEffect(() => {
    let live = true;
    api.get(`/website/products/${productId}/photos`).then((r) => live && setPhotos(unwrap<ProductPhoto[]>(r))).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [productId]);
  async function run(work: () => Promise<void>, done: string) {
    setBusy(true);
    setError("");
    try {
      await work();
      toast(done);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const add = (file: File) => {
    const p = pictureProblem(file, PHOTO_BYTES);
    if (p) return setError(p);
    void run(async () => {
      const form = new FormData();
      form.append("file", file);
      form.append("alt", alt.trim() || name);
      const r = unwrap<Saved<ProductPhoto>>(await api.post(`/website/products/${productId}/photos`, form));
      setPhotos((l) => [...(l ?? []), r.data]);
      setWarning(r.warning);
      setAlt("");
    }, "Photo added");
  };
  const order = (list: ProductPhoto[], done: string) => run(async () => setPhotos(unwrap<ProductPhoto[]>(await api.put(`/website/products/${productId}/photos/order`, { ids: list.map((p) => p.id) }))), done);
  if (!photos) return error ? <Banner tone="error">{error}</Banner> : <p className="text-sm text-grey-600">Loading the photos…</p>;
  return (
    <div className="space-y-3" data-testid="product-photos">
      {error && <Banner tone="error">{error}</Banner>}
      {warning && <Banner tone="warning" title="Check the wording">{warning}</Banner>}
      {photos.length === 0 && <p className="text-sm text-grey-700">No photo yet: the website shows a drawing.</p>}
      <ol className="grid gap-3 min-[601px]:grid-cols-2">
        {photos.map((p, i) => (
          <li key={p.id} data-testid="product-photo" className="flex gap-3 rounded-[14px] border border-line p-2">
            <img src={mediaUrl(p.mediaId)} alt={p.alt} className="size-24 shrink-0 rounded-[10px] bg-paper object-cover" />
            <div className="min-w-0 flex-1 space-y-1">
              {i === 0 ? <span className="inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2 py-0.5 text-xs font-semibold text-leaf-700"><Icon icon={Star} size={12} /> Main photo</span>
                : <button type="button" disabled={busy} onClick={() => void order([p, ...photos.filter((x) => x.id !== p.id)], "Main photo changed")} className="min-h-11 text-sm font-semibold text-leaf-700 underline">Make this the main photo</button>}
              <p className="text-sm text-ink">{p.alt}</p>
              <div className="flex">
                <button type="button" className={small} disabled={busy || i === 0} aria-label={`Move photo ${i + 1} up`} onClick={() => void order(move(photos, i, i - 1), "Order saved")}><Icon icon={ArrowUp} size={18} /></button>
                <button type="button" className={small} disabled={busy || i === photos.length - 1} aria-label={`Move photo ${i + 1} down`} onClick={() => void order(move(photos, i, i + 1), "Order saved")}><Icon icon={ArrowDown} size={18} /></button>
                {asking === p.id ? (
                  <span className="flex items-center gap-1">
                    <Button size="sm" variant="destructive" loading={busy} onClick={() => void run(async () => { await api.delete(`/website/product-photos/${p.id}`); setPhotos(photos.filter((x) => x.id !== p.id)); setAsking(""); }, "Photo deleted")}>Delete it</Button>
                    <Button size="sm" variant="ghost" onClick={() => setAsking("")}>Keep</Button>
                  </span>
                ) : <button type="button" className={small} disabled={busy} aria-label={`Delete photo ${i + 1}`} onClick={() => setAsking(p.id)}><Icon icon={Trash2} size={18} /></button>}
              </div>
            </div>
          </li>
        ))}
      </ol>
      {photos.length < PHOTOS_MAX ? (
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="What the photo shows" value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} placeholder={`For example: ${name} on a wooden table`} hint="Empty uses the product name." wrapperClassName="min-w-0 flex-1 basis-60" />
          <PickPicture label="Add a photo" name="Product photo" busy={busy} onFile={add} />
        </div>
      ) : <p className="text-sm text-grey-600">{PHOTOS_MAX} photos is the most.</p>}
      <p className="text-xs text-grey-600">JPG, PNG or WebP, up to 5 MB. The main photo shows in the moving products, on the product cards and first on the product page. Photos of all sizes of a product show together.</p>
    </div>
  );
}

export function ProductPhotosCard() {
  const rows = useProducts();
  const [id, setId] = useState("");
  const p = rows.find((x) => x.id === id);
  return (
    <SectionCard id="photos" title="6. Product photos" description="Pick a product and add its photos. The same photos are under Products → Edit." view={p ? `/shop?q=${encodeURIComponent(p.productName)}` : "/shop"}>
      <Select label="Product" value={id} onChange={(e) => setId(e.target.value)}>
        <option value="">Choose a product…</option>
        {rows.map((x) => <option key={x.id} value={x.id}>{x.productName} {x.variantOrSize}{x.isWebsiteAvailable ? "" : " (not on the website)"}</option>)}
      </Select>
      {p && <ProductPhotos key={p.id} productId={p.id} name={`${p.productName} ${p.variantOrSize}`} />}
    </SectionCard>
  );
}

// ---------- Titles on Home ----------
export function HeadingsCard({ value }: { value: Headings }) {
  const f = useSectionForm("headings", value);
  const rows: [keyof Headings, string, string][] = [
    ["categories", "Above the categories", "Shop by category"], ["freshLabel", "Small label above the fresh products", "Live from our stock"], ["fresh", "Above the fresh products", "Fresh this week"],
    ["reviews", "Above the reviews", "What customers say"], ["gallery", "Above the gallery pictures", "From our workshop"],
  ];
  const empty = rows.some(([k]) => k !== "freshLabel" && !f.form[k].trim());
  return (
    <SectionCard id="headings" title="7. Titles on Home" description="The titles of the other parts of the home page." view="/" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (empty ? f.setError("Only the small label may be empty.") : void f.save((x) => put("/website/headings", x)))} />}>
      <div className="grid gap-4 min-[601px]:grid-cols-2">
        {rows.map(([k, label, ph]) => <TextField key={k} label={label} value={f.form[k]} maxLength={60} placeholder={ph} onChange={(e) => f.setForm({ ...f.form, [k]: e.target.value })} />)}
      </div>
    </SectionCard>
  );
}

// ---------- Trust boxes and footer ----------
export function FooterCard({ value }: { value: FooterContent }) {
  const f = useSectionForm("footer", value);
  const v = f.form;
  const examples = [["Small batches, tracked", "Made, packed and recorded by batch"], ["Best-before on every pack", "Shown before you buy"], ["Secure UPI & card payments", "Through our payment partner"], ["Handmade in Pune", "One line about your workshop"]];
  const edit = (i: number, x: Partial<{ title: string; text: string }>) => f.setForm({ ...v, trust: v.trust.map((t, j) => (j === i ? { ...t, ...x } : t)) });
  return (
    <SectionCard id="footer" title="13. Trust boxes and footer" description="The four small boxes at the bottom of Home, and the last line of every page. The line under the logo is the tagline in card 1." view="/" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => void f.save((x) => put("/website/footer", x))} />}>
      <div className="grid gap-4 min-[601px]:grid-cols-2">
        {v.trust.map((t, i) => (
          <fieldset key={i} className="space-y-3 rounded-[16px] border border-line p-3">
            <legend className="px-1 text-sm font-semibold text-ink">Box {i + 1}</legend>
            <TextField label={`Box ${i + 1}: title`} value={t.title} maxLength={40} placeholder={examples[i]?.[0]} onChange={(e) => edit(i, { title: e.target.value })} />
            <TextField label={`Box ${i + 1}: text`} value={t.text} maxLength={90} placeholder={examples[i]?.[1]} onChange={(e) => edit(i, { text: e.target.value })} />
          </fieldset>
        ))}
      </div>
      <p className="text-xs text-grey-600">Empty a title and its text to hide that box.</p>
      <TextField label="Last line, on the right" value={v.note} maxLength={120} placeholder="For example: Made with care in Pune" hint="Empty shows “Secure payments by …”." onChange={(e) => f.setForm({ ...v, note: e.target.value })} />
    </SectionCard>
  );
}

// ---------- Google and sharing ----------
export function SeoCard({ value, maxBytes }: { value: Seo; maxBytes: number }) {
  const f = useSectionForm("seo", value);
  const v = f.form;
  return (
    <SectionCard id="seo" title="15. Google and sharing" description="What Google shows, and the picture when somebody shares the website on WhatsApp." view="/" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (!v.title.trim() ? f.setError("Type a page title.") : v.image && !v.image.alt.trim() ? f.setError("Describe the picture first.") : void f.save((x) => put("/website/seo", x)))} />}>
      <TextField label="Page title" value={v.title} maxLength={70} placeholder="Bhini Naturals | Handmade soaps and hair oils from Pune" hint={`${v.title.length}/70 characters`} onChange={(e) => f.setForm({ ...v, title: e.target.value })} />
      <TextArea label="Description" value={v.description} maxLength={170} rows={3} placeholder="Two short sentences on what you make and where." hint={`${v.description.length}/170 characters`} onChange={(e) => f.setForm({ ...v, description: e.target.value })} />
      <div>
        <p className="mb-1.5 text-sm font-semibold text-ink">In Google it looks like this</p>
        <div data-testid="seo-preview" className="rounded-[14px] border border-line p-3">
          <p className="text-base font-semibold text-leaf-700">{v.title || "Page title"}</p>
          <p className="text-sm text-grey-700">{v.description || "Description"}</p>
        </div>
      </div>
      <PicturesField label="Picture for sharing (optional)" items={v.image ? [v.image] : []} max={1} maxBytes={maxBytes} hint="A wide picture, about 1200 × 630. Empty uses the Bhini logo." onChange={(p) => f.setForm({ ...v, image: p[0] ?? null })} />
    </SectionCard>
  );
}
