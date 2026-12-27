"use client";

import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, DateField, Icon, SegmentedControl, SimpleText, Switch, TextArea, TextField, cx } from "@bhini/ui";

import api from "@/lib/api";
import { PicturesField } from "./home";
import {
  Band,
  Brand,
  MARKET,
  Policy,
  PolicySlug,
  Reorderable,
  SaveBar,
  SectionCard,
  Social,
  Story,
  move,
  unwrap,
  useSectionForm,
  type Saved,
} from "./shared";

const put = async <T,>(path: string, v: T) => unwrap<Saved<T>>(await api.put(path, v));

// ---------- 1. Brand and contact ----------
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isPlaceholder = (s: string) => /^\[.*\]$/.test(s.trim());

export function BrandCard({ value }: { value: Brand }) {
  const f = useSectionForm("brand", value);
  const v = f.form;
  const set = (k: keyof Brand) => (e: { target: { value: string } }) => f.setForm({ ...v, [k]: e.target.value });
  const wa = v.whatsapp.replace(/\s/g, "");
  const errors = {
    displayName: v.displayName.trim() ? "" : "Type the name shown on the website.",
    email: !v.email.trim() || isPlaceholder(v.email) || EMAIL.test(v.email.trim()) ? "" : "Email must look like name@example.com.",
    phone: /^(\[.*\]|[0-9+()\-\s]*)$/.test(v.phone) ? "" : "Phone may contain digits, spaces, +, - and brackets.",
    whatsapp: !wa || /^\d{10,15}$/.test(wa) ? "" : "Digits only, with the country code: 91 and then the 10-digit number.",
    mapUrl: !v.mapUrl.trim() || /^https:\/\/\S+$/.test(v.mapUrl.trim()) ? "" : "Paste the full map link, starting with https://.",
  };
  const bad = Object.values(errors).some(Boolean);
  return (
    <SectionCard id="brand" title="1. Brand and contact" description="Shown in the Contact dialog, on the Contact page and in the footer. An empty line hides that item." view="/contact" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (bad ? f.setError("Fix the marked fields first.") : void f.save((x) => put("/website/brand", { ...x, whatsapp: x.whatsapp.replace(/\s/g, "") })))} />}>
      <div className="grid gap-4 min-[601px]:grid-cols-2">
        <TextField label="Business name on the website" value={v.displayName} onChange={set("displayName")} maxLength={80} error={errors.displayName} placeholder="Bhini Naturals" />
        <TextField label="Tagline" value={v.tagline} onChange={set("tagline")} maxLength={120} placeholder="Natural care, made by hand in Pune." hint="The line under the logo at the bottom of every page." />
        <TextField label="Email" type="email" value={v.email} onChange={set("email")} maxLength={120} placeholder="hello@example.com" error={errors.email} />
        <TextField label="Phone" type="tel" value={v.phone} onChange={set("phone")} maxLength={40} placeholder="+91 98765 43210" error={errors.phone} />
        <TextField label="WhatsApp number" inputMode="numeric" value={v.whatsapp} onChange={set("whatsapp")} maxLength={20} placeholder="919876543210" hint="Digits only, with India’s code first: 91 then the 10-digit mobile number. Empty hides the Chat button." error={errors.whatsapp} />
        <TextArea label="Address" value={v.address} onChange={set("address")} maxLength={400} rows={3} placeholder="Shop or workshop, street, area, Pune 411 0xx" wrapperClassName="min-[601px]:col-span-2" />
        <TextField label="Map link" type="url" value={v.mapUrl} onChange={set("mapUrl")} maxLength={500} placeholder="https://maps.app.goo.gl/…" hint="In Google Maps: Share → Copy link." error={errors.mapUrl} wrapperClassName="min-[601px]:col-span-2" />
      </div>
    </SectionCard>
  );
}

// ---------- 2. Social and review links ----------
const handleToUrl = (kind: "instagram" | "facebook" | "youtube", s: string) => {
  const v = s.trim();
  if (!v || /^https?:\/\//i.test(v)) return v.replace(/^http:\/\//i, "https://");
  const m = /^@?([A-Za-z0-9._-]{1,60})$/.exec(v);
  if (!m) return null;
  return { instagram: "https://instagram.com/", facebook: "https://facebook.com/", youtube: "https://youtube.com/@" }[kind] + m[1];
};

export function SocialCard({ value }: { value: Social }) {
  const f = useSectionForm("social", value);
  const v = f.form;
  const rows: { key: keyof Social; label: string; hint: string; kind?: "instagram" | "facebook" | "youtube" }[] = [
    { key: "instagram", label: "Instagram", hint: "A link or a handle like @bhininaturals.", kind: "instagram" },
    { key: "facebook", label: "Facebook", hint: "A link or the page name.", kind: "facebook" },
    { key: "googleReviews", label: "Google reviews link", hint: "In Google Business Profile: Ask for reviews → copy the link. Shown as “Write a review on Google”." },
    { key: "youtube", label: "YouTube (optional)", hint: "A link or a handle.", kind: "youtube" },
  ];
  const preview = (r: (typeof rows)[number]) => (r.kind ? handleToUrl(r.kind, v[r.key]) : v[r.key].trim() ? (/^https:\/\/\S+$/.test(v[r.key].trim()) ? v[r.key].trim() : null) : "");
  const bad = rows.some((r) => preview(r) === null);
  return (
    <SectionCard id="social" title="2. Social and review links" description="Empty means the website hides that button." view="/contact" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (bad ? f.setError("Fix the marked links first.") : void f.save((x) => put("/website/social", x)))} />}>
      <div className="grid gap-4 min-[601px]:grid-cols-2">
        {rows.map((r) => {
          const url = preview(r);
          return (
            <div key={r.key}>
              <TextField label={r.label} value={v[r.key]} onChange={(e) => f.setForm({ ...v, [r.key]: e.target.value })} maxLength={500} hint={r.hint}
                error={url === null ? (r.kind ? "Type a link starting with https:// or a handle like @bhininaturals." : "Paste the full link, starting with https://.") : ""} />
              <p className="mt-1 truncate text-xs text-grey-700" data-testid={`social-preview-${r.key}`}>
                {url ? <>Opens: <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-leaf-700 underline">{url}</a></> : url === "" ? "Hidden on the website." : null}
              </p>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}

// ---------- 3. Top band ----------
export const BAND_SECONDS = { slow: 45, normal: 30, fast: 18 } as const;

export function BandPreview({ band }: { band: Band }) {
  const shown = band.messages.filter((m) => m.visible && m.text.trim());
  return (
    <div className="overflow-hidden rounded-[12px] bg-leaf-700 py-2 text-[13px] font-medium text-white" data-testid="band-preview" aria-label="Preview of the top band">
      <style>{`@keyframes bhBand{from{transform:translateX(0)}to{transform:translateX(-50%)}}`}</style>
      {shown.length ? (
        <div className="flex w-max gap-11 whitespace-nowrap pl-6" style={{ animation: `bhBand ${BAND_SECONDS[band.speed]}s linear infinite` }}>
          {[0, 1].map((copy) => (
            <span key={copy} aria-hidden={copy > 0 || undefined} className="flex gap-11">
              {shown.map((m, i) => <span key={i} className="flex gap-11"><span>{m.text}</span><span aria-hidden="true" className="text-leaf-200">✦</span></span>)}
            </span>
          ))}
        </div>
      ) : (
        <p className="px-4">No visible message: the band shows nothing.</p>
      )}
    </div>
  );
}

export function BandCard({ value }: { value: Band }) {
  const f = useSectionForm("band", value);
  const v = f.form;
  const [draft, setDraft] = useState("");
  const msgs = v.messages;
  const setMsgs = (m: Band["messages"]) => f.setForm({ ...v, messages: m });
  const tooLong = msgs.some((m) => m.text.length > 80);
  const empty = msgs.some((m) => !m.text.trim());
  const market = msgs.some((m) => MARKET.test(m.text));
  return (
    <SectionCard id="band" title="3. Top band (scrolling messages)" description="1 to 8 short messages, 80 characters each. Drag or use the arrows to change the order." view="/" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (tooLong || empty ? f.setError("Every message needs 1 to 80 characters.") : void f.save((x) => put("/website/band", x)))} />}>
      <Switch checked={v.enabled} onChange={(b) => f.setForm({ ...v, enabled: b })} label="Show the band on the website" />
      {v.enabled ? <BandPreview band={v} /> : <p className="text-sm text-grey-700">Switched off: the website shows no band.</p>}
      <Reorderable items={msgs} keyOf={(m) => String(msgs.indexOf(m))} label={(m) => `“${m.text.slice(0, 30)}”`} onMove={(a, b) => setMsgs(move(msgs, a, b))}
        render={(m, i) => (
          <div className="flex flex-wrap items-center gap-2">
            <TextField aria-label={`Message ${i + 1}`} value={m.text} maxLength={80} onChange={(e) => setMsgs(msgs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} wrapperClassName="min-w-0 flex-1" className={cx(!m.visible && "text-grey-600")} />
            <span className={cx("w-14 text-right text-xs", m.text.length > 72 ? "font-semibold text-sand-700" : "text-grey-600")}>{m.text.length}/80</span>
            <button type="button" onClick={() => setMsgs(msgs.map((x, j) => (j === i ? { ...x, visible: !x.visible } : x)))} aria-pressed={!m.visible} aria-label={m.visible ? `Hide message ${i + 1}` : `Show message ${i + 1}`} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper"><Icon icon={m.visible ? Eye : EyeOff} size={18} /></button>
            <button type="button" disabled={msgs.length <= 1} onClick={() => setMsgs(msgs.filter((_, j) => j !== i))} aria-label={`Delete message ${i + 1}`} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper disabled:opacity-30"><Icon icon={Trash2} size={18} /></button>
          </div>
        )} />
      {msgs.length < 8 && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setMsgs([...msgs, { text: draft.trim().slice(0, 80), visible: true }]); setDraft(""); } }}>
          <TextField label="New message" value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} wrapperClassName="min-w-0 flex-1" placeholder="Fresh batches every week" />
          <Button type="submit" variant="outline" icon={Plus} disabled={!draft.trim()}>Add message</Button>
        </form>
      )}
      {market && <p className="text-sm text-ink">The website does not mention the farmers market: please reword the marked message.</p>}
      <div>
        <p className="mb-1.5 text-sm font-semibold text-ink" id="band-speed">Speed</p>
        <SegmentedControl value={v.speed} onChange={(s) => f.setForm({ ...v, speed: s })} options={[{ value: "slow", label: "Slow" }, { value: "normal", label: "Normal" }, { value: "fast", label: "Fast" }]} label="Speed" />
        <p className="mt-1 text-xs text-grey-600">Visitors who switch off animations see one message at a time, changing every 4 seconds.</p>
      </div>
    </SectionCard>
  );
}

// ---------- 4. Our Story ----------
export function FormatHelp() {
  return <p className="text-xs text-grey-600">Formatting: an empty line starts a new paragraph · <b>**bold**</b> · <i>*italic*</i> · [link text](https://…)</p>;
}

export function TextWithPreview({ label, value, onChange, max, rows = 8, id, placeholder }: { placeholder?: string; label: string; value: string; onChange: (s: string) => void; max: number; rows?: number; id: string }) {
  return (
    <div className="grid gap-3 min-[1025px]:grid-cols-2">
      <TextArea id={id} label={label} value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} rows={rows} placeholder={placeholder} hint={`${value.length}/${max} characters`} />
      <div>
        <p className="mb-1.5 text-sm font-semibold text-ink">Preview</p>
        <div className="min-h-24 rounded-[12px] border border-line bg-paper px-3 py-1 text-sm leading-relaxed text-ink" data-testid={`${id}-preview`}>
          {value.trim() ? <SimpleText text={value} paragraphClassName="my-2" linkStyle={{ color: "var(--color-leaf-700)", fontWeight: 600, textDecoration: "underline" }} /> : <p className="my-2 text-grey-600">Nothing yet.</p>}
        </div>
      </div>
    </div>
  );
}

export function StoryCard({ value, max, maxBytes }: { value: Story; max: number; maxBytes: number }) {
  const f = useSectionForm("story", value);
  const v = f.form;
  return (
    <SectionCard id="story" title="8. Our Story" description="The company story on the Our Story page." view="/about" dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => (v.pictures.some((p) => !p.alt.trim()) ? f.setError("Describe every picture first.") : void f.save((x) => put("/website/story", x)))} />}>
      <div className="grid gap-4 min-[601px]:grid-cols-2">
        <TextField label="Title" value={v.title} maxLength={80} onChange={(e) => f.setForm({ ...v, title: e.target.value })} />
        <TextField label="Short intro line" value={v.intro} maxLength={200} onChange={(e) => f.setForm({ ...v, intro: e.target.value })} placeholder="Small batches, made by hand in Pune since 2015" hint="One sentence under the title." />
        <TextField label="Heading of the story" value={v.storyHeading} maxLength={80} placeholder="How it started" onChange={(e) => f.setForm({ ...v, storyHeading: e.target.value })} />
        <TextField label="Heading of “how we make”" value={v.makeHeading} maxLength={80} placeholder="How we make it" onChange={(e) => f.setForm({ ...v, makeHeading: e.target.value })} />
      </div>
      <FormatHelp />
      <TextWithPreview id="story-text" label="The story" value={v.story} max={8000} rows={10} placeholder="How Bhini began: who had the idea, the first product, the first customers." onChange={(s) => f.setForm({ ...v, story: s })} />
      <TextWithPreview id="story-make" label="How we make our products (optional)" value={v.howWeMake} max={4000} rows={6} placeholder="Where the ingredients come from, how a batch is made, how long it rests." onChange={(s) => f.setForm({ ...v, howWeMake: s })} />
      <PicturesField label="Pictures in the story (optional)" items={v.pictures} max={max} maxBytes={maxBytes} captions hint="Shown under the story on Our Story." onChange={(pictures) => f.setForm({ ...v, pictures })} />
    </SectionCard>
  );
}

// ---------- 9. Policies ----------
const POLICY_ORDER: { slug: PolicySlug; path: string }[] = [
  { slug: "shipping", path: "/policies/shipping" },
  { slug: "refund", path: "/policies/refund" },
  { slug: "privacy", path: "/policies/privacy" },
  { slug: "terms", path: "/policies/terms" },
];

/** Today in India (IST), as yyyy-mm-dd. */
const istToday = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);

function PolicyEditor({ slug, value, path }: { slug: PolicySlug; value: Policy; path: string }) {
  const f = useSectionForm(`policy-${slug}`, value);
  const v = f.form;
  const today = istToday();
  return (
    <SectionCard id={`policy-${slug}`} title={v.title || "Policy"} view={path} dirty={f.dirty} error={f.error} warning={f.warning}
      footer={<>
        <SaveBar dirty={f.dirty} busy={f.busy} onReset={f.reset} onSave={() => void f.save(async (x) => {
          const r = await put<Policy>(`/website/policies/${slug}`, x);
          const all = r.data as unknown as Record<PolicySlug, Policy>;
          return { data: all[slug], warning: r.warning };
        })} />
        {f.dirty && v.updatedOn !== today && <Button variant="ghost" size="sm" onClick={() => f.setForm({ ...v, updatedOn: today })}>Set “last updated” to today</Button>}
      </>}>
      <div className="grid gap-4 min-[601px]:grid-cols-[1fr_200px]">
        <TextField label="Title" value={v.title} maxLength={80} onChange={(e) => f.setForm({ ...v, title: e.target.value })} />
        <DateField label="Last updated" value={v.updatedOn ?? ""} onChange={(e) => f.setForm({ ...v, updatedOn: e.target.value || null })} />
      </div>
      <TextWithPreview id={`policy-${slug}-body`} label="Text" value={v.body} max={20000} rows={10} onChange={(s) => f.setForm({ ...v, body: s })} />
    </SectionCard>
  );
}

export function PoliciesCard({ value }: { value: Record<PolicySlug, Policy> }) {
  return (
    <div className="space-y-4" id="website-policies">
      <div>
        <h2 className="font-display text-lg font-bold text-ink">14. Policies</h2>
        <p className="mt-1 text-sm text-grey-600">Each policy has its own page, linked from the footer.</p>
        <FormatHelp />
      </div>
      {POLICY_ORDER.map((p) => <PolicyEditor key={p.slug} slug={p.slug} value={value[p.slug]} path={p.path} />)}
    </div>
  );
}

