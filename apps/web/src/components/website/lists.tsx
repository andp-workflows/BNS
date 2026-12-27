"use client";
/* eslint-disable @next/next/no-img-element -- website pictures come from the API (/public/media, cached a year); next/image would need per-environment remotePatterns. */

import { Download, Eye, EyeOff, FileSpreadsheet, ImagePlus, Pencil, Plus, Star, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Banner, Button, DateField, Dialog, FileDrop, Icon, Select, Sheet, Switch, TextArea, TextField, cx, useToast, dmy } from "@bhini/ui";

import api from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { PickPicture } from "./home";
import {
  Faq,
  IMAGE_TYPES,
  MARKET,
  Person,
  Picture,
  Review,
  Reorderable,
  SaveBar,
  SectionCard,
  Stars,
  StarsInput,
  errorText,
  mediaUrl,
  move,
  pictureProblem,
  same,
  unwrap,
  useDirty,
  useSectionForm,
  words,
  type Saved,
} from "./shared";

const MB = 1024 * 1024;
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);

// ---------- shared list plumbing ----------
/** A list kept locally; the order is saved with its own button. */
function useList<T extends { id: string }>(key: string, initial: T[]) {
  const [items, setItems] = useState(initial);
  const [savedOrder, setSavedOrder] = useState(initial.map((x) => x.id));
  const orderDirty = !same(items.map((x) => x.id), savedOrder);
  useDirty(`${key}-order`, orderDirty);
  return {
    items,
    setItems,
    orderDirty,
    markOrderSaved: (ids = items.map((x) => x.id)) => setSavedOrder(ids),
    upsert: (x: T) => {
      setItems((l) => (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [...l, x]));
      setSavedOrder((o) => (o.includes(x.id) ? o : [...o, x.id]));
    },
    drop: (id: string) => {
      setItems((l) => l.filter((y) => y.id !== id));
      setSavedOrder((o) => o.filter((y) => y !== id));
    },
  };
}

function ConfirmDelete({ what, open, onClose, onConfirm, busy, children }: { what: string; open: boolean; onClose: () => void; onConfirm: () => void; busy: boolean; children?: ReactNode }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Delete ${what}?`}
      actions={<><Button variant="ghost" onClick={onClose} disabled={busy}>Keep it</Button><Button variant="destructive" onClick={onConfirm} loading={busy}>Delete</Button></>}>
      {children ?? "It disappears from the website straight away. This cannot be undone."}
    </Dialog>
  );
}

function OrderBar({ dirty, busy, onSave, onReset }: { dirty: boolean; busy: boolean; onSave: () => void; onReset: () => void }) {
  if (!dirty) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-sand-100 px-3 py-2 text-sm text-ink">
      <span className="flex-1">The new order is not saved yet.</span>
      <Button size="sm" onClick={onSave} loading={busy}>Save order</Button>
      <Button size="sm" variant="ghost" onClick={onReset} disabled={busy}>Undo</Button>
    </div>
  );
}

function VisiblePill({ visible }: { visible: boolean }) {
  return <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", visible ? "bg-leaf-100 text-leaf-700" : "bg-paper text-grey-700")}>{visible ? "Shown" : "Hidden"}</span>;
}

/** Saves the order of a list; reports through the toast. */
function useOrderSave(path: string) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (ids: string[], done: () => void) => {
    setBusy(true);
    setError("");
    try {
      await api.put(path, { ids });
      done();
      toast("Order saved");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}

// ---------- 5. Founders ----------
type PersonDraft = Omit<Person, "id" | "sortOrder"> & { id?: string };
const NEW_PERSON: PersonDraft = { name: "", role: "Founder", bio: "", quote: "", photoId: null, morePhotoIds: [], visible: true };

function PersonEditor({ draft, onClose, onSaved, maxBytes, maxMore }: { maxMore: number; draft: PersonDraft; onClose: () => void; onSaved: (p: Person, warning: string | null) => void; maxBytes: number }) {
  const [v, setV] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const n = words(v.bio);
  useDirty("founder-editor", !same(v, draft));
  async function upload(f: File, more = false) {
    const p = pictureProblem(f, maxBytes);
    if (p) return setError(p);
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", f);
      form.append("alt", v.name || "Founder photo");
      const r = unwrap<{ id: string }>(await api.post("/website/media", form));
      setV((x) => (more ? { ...x, morePhotoIds: [...x.morePhotoIds.filter((y) => y !== r.id), r.id] } : { ...x, photoId: r.id }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setUploading(false);
    }
  }
  async function save() {
    if (!v.name.trim()) return setError("Type the person’s name.");
    setBusy(true);
    setError("");
    try {
      const body = { name: v.name, role: v.role, bio: v.bio, quote: v.quote, photoId: v.photoId, morePhotoIds: v.morePhotoIds, visible: v.visible };
      const r = unwrap<Saved<Person>>(draft.id ? await api.patch(`/website/founders/${draft.id}`, body) : await api.post("/website/founders", body));
      onSaved(r.data, r.warning);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open onClose={onClose} title={draft.id ? `Edit ${draft.name}` : "Add a person"} width={520}
      footer={<div className="flex gap-2 pb-3"><Button onClick={() => void save()} loading={busy} disabled={uploading}>Save</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>}>
      <div className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <div className="flex items-center gap-4">
          <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-paper">
            {v.photoId ? <img src={mediaUrl(v.photoId)} alt="" className="size-full object-cover" /> : <span className="text-xs text-grey-600">No photo</span>}
          </div>
          <div className="space-y-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[12px] border border-leaf-700 px-4 text-sm font-semibold text-leaf-700">
              <Icon icon={ImagePlus} size={18} /> {uploading ? "Uploading…" : v.photoId ? "Change photo" : "Add photo"}
              <input type="file" accept={IMAGE_TYPES.join(",")} className="sr-only" aria-label="Photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
            </label>
            {v.photoId && <Button variant="ghost" size="sm" onClick={() => setV({ ...v, photoId: null })}>Remove photo</Button>}
            <p className="text-xs text-grey-600">JPG, PNG or WebP, up to {Math.round(maxBytes / MB)} MB. A square photo works best.</p>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-ink">More photos (optional, up to {maxMore})</p>
          <div className="flex flex-wrap items-center gap-2">
            {v.morePhotoIds.map((id, i) => (
              <span key={id} data-testid="more-photo" className="relative">
                <img src={mediaUrl(id)} alt="" className="size-20 rounded-[12px] border border-line object-cover" />
                <button type="button" aria-label={`Remove photo ${i + 2}`} onClick={() => setV({ ...v, morePhotoIds: v.morePhotoIds.filter((x) => x !== id) })} className="absolute -right-2 -top-2 grid size-11 place-items-center"><span className="grid size-7 place-items-center rounded-full border border-line bg-white text-ink"><Icon icon={Trash2} size={14} /></span></button>
              </span>
            ))}
            {v.morePhotoIds.length < maxMore && <PickPicture label="Add another photo" name="Another photo" busy={uploading} onFile={(f) => void upload(f, true)} />}
          </div>
        </div>
        <TextField label="Name" placeholder="For example: Asha Rao" value={v.name} maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <TextField label="Role" placeholder="Founder" value={v.role} maxLength={60} onChange={(e) => setV({ ...v, role: e.target.value })} hint="For example Founder or Co-founder." />
        <TextArea label="Bio" placeholder="How you started, what you make and what matters to you. Write as you would tell a customer." value={v.bio} maxLength={1500} rows={7} onChange={(e) => setV({ ...v, bio: e.target.value })}
          hint={<span className={cx(n && (n < 80 || n > 150) ? "font-semibold text-sand-700" : "")}>{n} words · 80 to 150 words read best</span>} />
        <TextArea label="Quote (optional)" placeholder="One sentence you often say to customers" value={v.quote} maxLength={300} rows={2} onChange={(e) => setV({ ...v, quote: e.target.value })} />
        <Switch checked={v.visible} onChange={(b) => setV({ ...v, visible: b })} label="Show on the website" />
        {MARKET.test(`${v.name} ${v.role} ${v.bio} ${v.quote}`) && <p className="text-sm text-ink">The website does not mention the farmers market: please reword.</p>}
      </div>
    </Sheet>
  );
}

export function FoundersCard({ heading, people, max, maxBytes, maxMore }: { heading: string; people: Person[]; max: number; maxBytes: number; maxMore: number }) {
  const f = useSectionForm("founders", { heading });
  const list = useList("founders", people);
  const order = useOrderSave("/website/founders/order");
  const [edit, setEdit] = useState<PersonDraft | null>(null);
  const [del, setDel] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const toast = useToast();
  const visible = list.items.filter((p) => p.visible).length;
  const auto = visible > 1 ? "Meet the founders" : "Meet the founder";
  async function remove() {
    if (!del) return;
    setBusy(true);
    try {
      await api.delete(`/website/founders/${del.id}`);
      list.drop(del.id);
      toast("Deleted");
      setDel(null);
    } catch (e) {
      f.setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard id="founders" title="9. Founders" description={`Up to ${max} people, shown on Our Story after the story. One person shows alone; two or more show side by side.`} view="/about#founders" dirty={f.dirty || list.orderDirty} error={f.error || order.error} warning={f.warning || warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => void f.save((x) => api.put("/website/founders-settings", x).then((r) => unwrap<Saved<{ heading: string }>>(r)))} label="Save heading" />}>
      <TextField label="Heading" value={f.form.heading} maxLength={60} onChange={(e) => f.setForm({ heading: e.target.value })} placeholder={auto} hint={`Empty uses “${auto}”.`} />
      <OrderBar dirty={list.orderDirty} busy={order.busy} onReset={() => list.setItems([...people].filter((p) => list.items.some((x) => x.id === p.id)))} onSave={() => void order.save(list.items.map((x) => x.id), () => list.markOrderSaved())} />
      {list.items.length ? (
        <Reorderable items={list.items} keyOf={(p) => p.id} label={(p) => p.name} onMove={(a, b) => list.setItems(move(list.items, a, b))}
          render={(p) => (
            <div className="flex items-center gap-3 py-1" data-testid="founder-row">
              <div className="size-14 shrink-0 overflow-hidden rounded-full border border-line bg-paper">{p.photoId && <img src={mediaUrl(p.photoId)} alt="" className="size-full object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{p.name}</p>
                <p className="truncate text-sm text-grey-700">{p.role} · {words(p.bio)} words</p>
              </div>
              <VisiblePill visible={p.visible} />
              <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit(p)}>Edit</Button>
              <button type="button" aria-label={`Delete ${p.name}`} onClick={() => setDel(p)} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper"><Icon icon={Trash2} size={18} /></button>
            </div>
          )} />
      ) : <p className="text-sm text-grey-600">No one yet: the website hides the founders part.</p>}
      <Button variant="outline" icon={Plus} disabled={list.items.length >= max} onClick={() => setEdit(NEW_PERSON)}>{list.items.length >= max ? `${max} people is the most` : "Add a person"}</Button>
      {edit && <PersonEditor draft={edit} maxBytes={maxBytes} maxMore={maxMore} onClose={() => setEdit(null)} onSaved={(p, w) => { list.upsert(p); setWarning(w); setEdit(null); toast("Saved"); }} />}
      <ConfirmDelete what={del?.name ?? "this person"} open={!!del} onClose={() => setDel(null)} onConfirm={() => void remove()} busy={busy} />
    </SectionCard>
  );
}

// ---------- 6. Gallery ----------
function PictureEditor({ picture, onClose, onSaved }: { picture: Picture; onClose: () => void; onSaved: (p: Picture) => void }) {
  const [v, setV] = useState({ caption: picture.caption, alt: picture.alt, visible: picture.visible });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!v.alt.trim()) return setError("Describe the picture: the alt text is required.");
    setBusy(true);
    try {
      onSaved(unwrap<Saved<Picture>>(await api.patch(`/website/gallery/${picture.id}`, v)).data);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open onClose={onClose} title="Edit picture" width={480}
      footer={<div className="flex gap-2 pb-3"><Button onClick={() => void save()} loading={busy}>Save</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>}>
      <div className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <img src={mediaUrl(picture.mediaId)} alt="" className="max-h-64 w-full rounded-[14px] bg-paper object-contain" />
        <TextField label="Alt text (required)" value={v.alt} maxLength={200} onChange={(e) => setV({ ...v, alt: e.target.value })} hint="What the picture shows, for people who cannot see it." />
        <TextField label="Caption (optional)" value={v.caption} maxLength={200} onChange={(e) => setV({ ...v, caption: e.target.value })} />
        <Switch checked={v.visible} onChange={(b) => setV({ ...v, visible: b })} label="Show on the website" />
      </div>
    </Sheet>
  );
}

export function GalleryCard({ settings, pictures, max, maxBytes }: { settings: { onStory: boolean; onHome: boolean }; pictures: Picture[]; max: number; maxBytes: number }) {
  const f = useSectionForm("gallery", settings);
  const list = useList("gallery", pictures);
  const order = useOrderSave("/website/gallery/order");
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [uploadKey, setUploadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Picture | null>(null);
  const [del, setDel] = useState<Picture | null>(null);
  const full = list.items.length >= max;
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError("Choose a picture first.");
    const p = pictureProblem(file, maxBytes);
    if (p) return setError(p);
    if (!alt.trim()) return setError("Describe the picture: the alt text is required.");
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("alt", alt);
      form.append("caption", caption);
      list.upsert(unwrap<Saved<Picture>>(await api.post("/website/gallery", form)).data);
      setFile(null);
      setAlt("");
      setCaption("");
      setUploadKey((k) => k + 1);
      toast("Picture added");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!del) return;
    setBusy(true);
    try {
      await api.delete(`/website/gallery/${del.id}`);
      list.drop(del.id);
      setDel(null);
      toast("Deleted");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard id="gallery" title="10. Gallery" description={`Up to ${max} pictures (JPG, PNG or WebP, ${Math.round(maxBytes / MB)} MB each). Shown on Our Story, and on Home as “From our workshop” if you switch it on.`} view="/about#gallery" dirty={f.dirty || list.orderDirty} error={f.error || order.error || error}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => void f.save((x) => api.put("/website/gallery-settings", x).then((r) => unwrap<Saved<typeof x>>(r)))} label="Save where it shows" />}>
      <div className="flex flex-wrap gap-6">
        <Switch checked={f.form.onStory} onChange={(b) => f.setForm({ ...f.form, onStory: b })} label="Show on Our Story" />
        <Switch checked={f.form.onHome} onChange={(b) => f.setForm({ ...f.form, onHome: b })} label="Show “From our workshop” on Home" />
      </div>
      {full ? <Banner tone="info">{max} pictures is the most. Delete one to add another.</Banner> : (
        <form onSubmit={(e) => void add(e)} className="grid gap-3 rounded-[16px] border border-line p-3 min-[1025px]:grid-cols-[1fr_1fr]" data-testid="gallery-upload">
          <FileDrop key={uploadKey} accept={IMAGE_TYPES.join(",")} label="Choose a picture" hint={`JPG, PNG or WebP, up to ${Math.round(maxBytes / MB)} MB`} onFile={(x) => { setFile(x); setError(pictureProblem(x, maxBytes)); }} />
          <div className="space-y-3">
            <TextField label="Alt text (required)" value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} hint="What the picture shows, for people who cannot see it." />
            <TextField label="Caption (optional)" value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} />
            <Button type="submit" icon={Upload} loading={busy} disabled={!file || !alt.trim()}>Add picture</Button>
          </div>
        </form>
      )}
      <OrderBar dirty={list.orderDirty} busy={order.busy} onReset={() => list.setItems([...pictures].filter((p) => list.items.some((x) => x.id === p.id)))} onSave={() => void order.save(list.items.map((x) => x.id), () => list.markOrderSaved())} />
      {list.items.length ? (
        <Reorderable items={list.items} keyOf={(p) => p.id} label={(p) => p.alt} onMove={(a, b) => list.setItems(move(list.items, a, b))}
          render={(p) => (
            <div className="flex items-center gap-3" data-testid="gallery-row">
              <img src={mediaUrl(p.mediaId)} alt="" className="size-16 shrink-0 rounded-[10px] bg-paper object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{p.caption || <span className="text-grey-600">No caption</span>}</p>
                <p className="truncate text-xs text-grey-700">Alt: {p.alt}</p>
              </div>
              <VisiblePill visible={p.visible} />
              <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit(p)}>Edit</Button>
              <button type="button" aria-label={`Delete picture ${p.alt}`} onClick={() => setDel(p)} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper"><Icon icon={Trash2} size={18} /></button>
            </div>
          )} />
      ) : <p className="text-sm text-grey-600">No pictures yet: the website hides the gallery.</p>}
      {edit && <PictureEditor picture={edit} onClose={() => setEdit(null)} onSaved={(p) => { list.upsert(p); setEdit(null); toast("Saved"); }} />}
      <ConfirmDelete what="this picture" open={!!del} onClose={() => setDel(null)} onConfirm={() => void remove()} busy={busy} />
    </SectionCard>
  );
}

// ---------- 7. Reviews ----------
interface ProductOption { id: string; productName: string; variantOrSize: string; sku: string; isActive: boolean }
type ReviewDraft = Omit<Review, "id" | "product" | "sku"> & { id?: string };
const SOURCES = ["Direct", "Google", "Instagram", "Facebook", "Market"] as const;
const SOURCE_LABEL: Record<string, string> = { Direct: "Direct (WhatsApp, phone, in person)", Google: "Google", Instagram: "Instagram", Facebook: "Facebook", Market: "In person at an event" };
const newReview = (): ReviewDraft => ({ name: "", productId: null, stars: 5, text: "", reviewedOn: today(), source: "Direct", visible: true, featured: false });

interface ImportResult {
  dryRun: boolean;
  fatal: string | null;
  summary: { rows: number; new: number; unchanged: number; errors: number; imported: number };
  lines: { row: number; status: "NEW" | "SAME" | "ERROR"; label: string; messages: string[] }[];
  warning: string | null;
}

function ReviewEditor({ draft, products, featuredLeft, onClose, onSaved }: { draft: ReviewDraft; products: ProductOption[]; featuredLeft: number; onClose: () => void; onSaved: (w: string | null) => void }) {
  const [v, setV] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDirty("review-editor", !same(v, draft));
  async function save() {
    if (!v.name.trim() || !v.text.trim()) return setError("Name and review text are required.");
    setBusy(true);
    setError("");
    try {
      const body = { name: v.name, productId: v.productId, stars: v.stars, text: v.text, reviewedOn: v.reviewedOn, source: v.source, visible: v.visible, featured: v.featured };
      const r = unwrap<Saved<Review>>(draft.id ? await api.patch(`/website/reviews/${draft.id}`, body) : await api.post("/website/reviews", body));
      onSaved(r.warning);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const canFeature = v.featured || featuredLeft > 0;
  return (
    <Sheet open onClose={onClose} title={draft.id ? "Edit review" : "Add a review"} width={520}
      footer={<div className="flex gap-2 pb-3"><Button onClick={() => void save()} loading={busy}>Save</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>}>
      <div className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <TextField label="Name as shown" value={v.name} maxLength={60} onChange={(e) => setV({ ...v, name: e.target.value })} hint="A first name or initials, as the customer agreed." />
        <div>
          <p id="review-stars" className="mb-1.5 text-sm font-semibold text-ink">Stars</p>
          <StarsInput id="review-stars" value={v.stars} onChange={(n) => setV({ ...v, stars: n })} />
        </div>
        <TextArea label="Review" value={v.text} maxLength={600} rows={5} onChange={(e) => setV({ ...v, text: e.target.value })} hint={`${v.text.length}/600 characters`} />
        <Select label="Product (optional)" value={v.productId ?? ""} onChange={(e) => setV({ ...v, productId: e.target.value || null })}>
          <option value="">Not about one product</option>
          {products.filter((p) => p.isActive || p.id === v.productId).map((p) => <option key={p.id} value={p.id}>{p.productName} {p.variantOrSize} ({p.sku})</option>)}
        </Select>
        <div className="grid gap-4 min-[601px]:grid-cols-2">
          <DateField label="Date" value={v.reviewedOn} max={today()} onChange={(e) => setV({ ...v, reviewedOn: e.target.value })} />
          <Select label="Where it came from" value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })} hint="For your records only: never shown on the website.">
            {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
          </Select>
        </div>
        <Switch checked={v.visible} onChange={(b) => setV({ ...v, visible: b })} label="Show on the website" />
        <Switch checked={v.featured} disabled={!canFeature} onChange={(b) => setV({ ...v, featured: b })} label={canFeature ? "Feature on Home (“What customers say”)" : "Feature on Home: 6 already featured"} />
        {MARKET.test(`${v.name} ${v.text}`) && <p className="text-sm text-ink">The website does not mention the farmers market: please reword.</p>}
      </div>
    </Sheet>
  );
}

function ReviewsExcel({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<"template" | "export" | "check" | "import" | null>(null);
  const [error, setError] = useState("");
  const [key, setKey] = useState(0);
  const toast = useToast();
  async function download(path: string, name: string, kind: "template" | "export") {
    setBusy(kind);
    setError("");
    try {
      saveBlob((await api.get(path, { responseType: "blob" })).data as Blob, name);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  async function send(confirm: boolean) {
    if (!file) return;
    setBusy(confirm ? "import" : "check");
    setError("");
    try {
      const form = new FormData();
      form.append("confirm", String(confirm));
      form.append("file", file);
      const r = unwrap<ImportResult>(await api.post("/website/reviews/import", form));
      setResult(r);
      if (confirm && !r.fatal) {
        toast(`${r.summary.imported} review${r.summary.imported === 1 ? "" : "s"} imported`);
        setFile(null);
        setKey((k) => k + 1);
        onImported();
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  const stamp = today();
  return (
    <details className="rounded-[16px] border border-line p-3" data-testid="reviews-excel">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-ink"><Icon icon={FileSpreadsheet} size={18} /> Many reviews at once (Excel)</summary>
      <div className="mt-3 space-y-3">
        {error && <Banner tone="error">{error}</Banner>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={Download} loading={busy === "template"} onClick={() => void download("/website/reviews/template", "reviews-template.xlsx", "template")}>1. Download template</Button>
          <Button variant="outline" icon={Download} loading={busy === "export"} onClick={() => void download("/website/reviews/export", `reviews-${stamp}.xlsx`, "export")}>Export all reviews (.xlsx)</Button>
        </div>
        <FileDrop key={key} accept=".xlsx" label="2. Choose the filled template" onFile={(f) => { setFile(f); setResult(null); }} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!file} loading={busy === "check"} onClick={() => void send(false)}>3. Check it (nothing is saved)</Button>
          {result?.dryRun && !result.fatal && result.summary.new > 0 && result.summary.errors === 0 && (
            <Button loading={busy === "import"} onClick={() => void send(true)}>4. Import {result.summary.new} review{result.summary.new === 1 ? "" : "s"}</Button>
          )}
        </div>
        {result && (
          <div className="space-y-2 text-sm text-ink" data-testid="reviews-import-result">
            {result.fatal ? <Banner tone="error">{result.fatal}</Banner> : (
              <p>{result.dryRun ? "Checked, nothing saved yet:" : "Imported:"} {result.summary.rows} rows · {result.summary.new} new · {result.summary.unchanged} already there · {result.summary.errors} with problems{result.dryRun ? "" : ` · ${result.summary.imported} saved`}.</p>
            )}
            {result.warning && <Banner tone="warning" title="Check the wording">{result.warning}</Banner>}
            {result.lines.filter((l) => l.status === "ERROR").length > 0 && (
              <ul className="space-y-1">
                {result.lines.filter((l) => l.status === "ERROR").map((l) => <li key={l.row}><b>Row {l.row}</b> {l.label}: {l.messages.join(" ")}</li>)}
              </ul>
            )}
            {result.dryRun && result.summary.errors > 0 && <p>Fix the rows above in Excel and choose the file again.</p>}
          </div>
        )}
      </div>
    </details>
  );
}

export function ReviewsCard({ reviews, maxFeatured, googleUrl }: { reviews: Review[]; maxFeatured: number; googleUrl: string }) {
  const [items, setItems] = useState(reviews);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [edit, setEdit] = useState<ReviewDraft | null>(null);
  const [del, setDel] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const toast = useToast();
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    api.get("/products").then((r) => setProducts(r.data?.data ?? [])).catch(() => setProducts([]));
  }, []);
  const reload = async () => setItems(unwrap<Review[]>(await api.get("/website/reviews")) ?? []);
  const shown = items.filter((r) => r.visible);
  const average = shown.length ? Math.round((shown.reduce((s, r) => s + r.stars, 0) / shown.length) * 10) / 10 : null;
  const featured = items.filter((r) => r.featured).length;
  const q = filter.trim().toLowerCase();
  const listed = q ? items.filter((r) => `${r.name} ${r.text} ${r.product ?? ""}`.toLowerCase().includes(q)) : items;
  async function toggle(r: Review, k: "visible" | "featured") {
    setError("");
    try {
      const body = { name: r.name, productId: r.productId, stars: r.stars, text: r.text, reviewedOn: r.reviewedOn, source: r.source, visible: r.visible, featured: r.featured, [k]: !r[k] };
      await api.patch(`/website/reviews/${r.id}`, body);
      await reload();
      toast("Saved");
    } catch (e) {
      setError(errorText(e));
    }
  }
  async function remove() {
    if (!del) return;
    setBusy(true);
    try {
      await api.delete(`/website/reviews/${del.id}`);
      await reload();
      setDel(null);
      toast("Deleted");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard id="reviews" title="11. Reviews" description="Reviews customers gave you, typed in or imported from Excel. The average and the count use only the reviews shown on the website." view="/?reviews=1" error={error} warning={warning}>
      <div className="flex flex-wrap items-center gap-4 rounded-[16px] bg-paper px-4 py-3" data-testid="reviews-stats">
        {average !== null ? <><Stars value={average} size={20} /><p className="text-sm text-ink"><b>{average.toFixed(1)}</b> out of 5 from <b>{shown.length}</b> review{shown.length === 1 ? "" : "s"} shown</p></> : <p className="text-sm text-ink">No review shown yet: the website hides the rating.</p>}
        <p className="text-sm text-grey-700">{featured} of {maxFeatured} featured on Home</p>
        {!googleUrl && <p className="text-xs text-grey-700">Add the Google reviews link in section 2 to show “Write a review on Google”.</p>}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Button icon={Plus} onClick={() => setEdit(newReview())}>Add a review</Button>
        {items.length > 5 && <TextField aria-label="Find a review" placeholder="Find by name, words or product" value={filter} onChange={(e) => setFilter(e.target.value)} wrapperClassName="min-w-0 flex-1" />}
      </div>
      <ReviewsExcel onImported={() => void reload()} />
      {listed.length ? (
        <ul className="divide-y divide-line rounded-[16px] border border-line" data-testid="reviews-list">
          {listed.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 p-3" data-testid="review-row">
              <div className="min-w-0 flex-1 basis-64">
                <p className="flex flex-wrap items-center gap-2 text-sm"><b className="text-ink">{r.name}</b><Stars value={r.stars} size={14} /><span className="text-grey-700">{dmy(r.reviewedOn)}</span>{r.product && <span className="text-grey-700">· {r.product}</span>}</p>
                <p className="mt-1 line-clamp-2 text-sm text-ink">{r.text}</p>
                <p className="mt-1 text-xs text-grey-600">From: {SOURCE_LABEL[r.source] ?? r.source}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => void toggle(r, "visible")} aria-pressed={!r.visible} aria-label={r.visible ? `Hide review by ${r.name}` : `Show review by ${r.name}`} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper"><Icon icon={r.visible ? Eye : EyeOff} size={18} /></button>
                <button type="button" disabled={!r.featured && featured >= maxFeatured} onClick={() => void toggle(r, "featured")} aria-pressed={r.featured} aria-label={r.featured ? `Stop featuring review by ${r.name}` : `Feature review by ${r.name} on Home`} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper disabled:opacity-30"><Star size={18} strokeWidth={1.6} className={cx("text-ink", r.featured ? "fill-sand-500" : "fill-white")} aria-hidden="true" /></button>
                <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit({ ...r })}>Edit</Button>
                <button type="button" aria-label={`Delete review by ${r.name}`} onClick={() => setDel(r)} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper"><Icon icon={Trash2} size={18} /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-grey-600">{q ? "No review matches." : "No reviews yet."}</p>}
      {edit && <ReviewEditor draft={edit} products={products} featuredLeft={maxFeatured - featured} onClose={() => setEdit(null)} onSaved={(w) => { setWarning(w); setEdit(null); toast("Saved"); void reload(); }} />}
      <ConfirmDelete what={`the review by ${del?.name ?? ""}`} open={!!del} onClose={() => setDel(null)} onConfirm={() => void remove()} busy={busy} />
    </SectionCard>
  );
}

// ---------- 12. FAQs ----------
type FaqDraft = Omit<Faq, "id" | "sortOrder"> & { id?: string };

function FaqEditor({ draft, onClose, onSaved }: { draft: FaqDraft; onClose: () => void; onSaved: (f: Faq, w: string | null) => void }) {
  const [v, setV] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDirty("faq-editor", !same(v, draft));
  async function save() {
    if (!v.question.trim() || !v.answer.trim()) return setError("Question and answer are required.");
    setBusy(true);
    try {
      const body = { question: v.question, answer: v.answer, visible: v.visible };
      const r = unwrap<Saved<Faq>>(draft.id ? await api.patch(`/website/faqs/${draft.id}`, body) : await api.post("/website/faqs", body));
      onSaved(r.data, r.warning);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open onClose={onClose} title={draft.id ? "Edit question" : "Add a question"} width={520}
      footer={<div className="flex gap-2 pb-3"><Button onClick={() => void save()} loading={busy}>Save</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>}>
      <div className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <TextField label="Question" value={v.question} maxLength={200} onChange={(e) => setV({ ...v, question: e.target.value })} />
        <TextArea label="Answer" value={v.answer} maxLength={2000} rows={6} onChange={(e) => setV({ ...v, answer: e.target.value })} hint={`${v.answer.length}/2000 · **bold**, *italic* and [links](https://…) work.`} />
        <Switch checked={v.visible} onChange={(b) => setV({ ...v, visible: b })} label="Show on the website" />
      </div>
    </Sheet>
  );
}

export function FaqsCard({ faqs }: { faqs: Faq[] }) {
  const list = useList("faqs", faqs);
  const order = useOrderSave("/website/faqs/order");
  const toast = useToast();
  const [edit, setEdit] = useState<FaqDraft | null>(null);
  const [del, setDel] = useState<Faq | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  async function remove() {
    if (!del) return;
    setBusy(true);
    try {
      await api.delete(`/website/faqs/${del.id}`);
      list.drop(del.id);
      setDel(null);
      toast("Deleted");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard id="faqs" title="12. Questions and answers (FAQs)" description="Shown on the FAQs page, in this order." view="/policies/faqs" dirty={list.orderDirty} error={error || order.error} warning={warning}>
      <OrderBar dirty={list.orderDirty} busy={order.busy} onReset={() => list.setItems([...faqs].filter((p) => list.items.some((x) => x.id === p.id)))} onSave={() => void order.save(list.items.map((x) => x.id), () => list.markOrderSaved())} />
      {list.items.length ? (
        <Reorderable items={list.items} keyOf={(x) => x.id} label={(x) => x.question} onMove={(a, b) => list.setItems(move(list.items, a, b))}
          render={(x) => (
            <div className="flex items-center gap-3 py-1" data-testid="faq-row">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{x.question}</p>
                <p className="line-clamp-1 text-xs text-grey-700">{x.answer}</p>
              </div>
              <VisiblePill visible={x.visible} />
              <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit(x)}>Edit</Button>
              <button type="button" aria-label={`Delete question ${x.question}`} onClick={() => setDel(x)} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper"><Icon icon={Trash2} size={18} /></button>
            </div>
          )} />
      ) : <p className="text-sm text-grey-600">No questions yet.</p>}
      <Button variant="outline" icon={Plus} onClick={() => setEdit({ question: "", answer: "", visible: true })}>Add a question</Button>
      {edit && <FaqEditor draft={edit} onClose={() => setEdit(null)} onSaved={(x, w) => { list.upsert(x); setWarning(w); setEdit(null); toast("Saved"); }} />}
      <ConfirmDelete what="this question" open={!!del} onClose={() => setDel(null)} onConfirm={() => void remove()} busy={busy} />
    </SectionCard>
  );
}
