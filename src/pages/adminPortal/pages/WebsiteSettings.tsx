import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getWebsiteSettings, saveWebsiteSettings, type WebsiteSettings as Settings } from "../api/portalApi";
import { Btn, Card, ErrorState, Icon, Loading, Note } from "../ui";

// What the company website says that no other part of the portal decides: where we go next, how to reach us, and our links.

type LinkKey = "playStoreUrl" | "instagram" | "linkedin" | "youtube" | "facebook" | "x";
const LINKS: { key: LinkKey; label: string; example: string; help?: string }[] = [
  { key: "playStoreUrl", label: "Google Play", example: "https://play.google.com/store/apps/details?id=…", help: "Leave empty until the app is there. The website then says it is launching soon." },
  { key: "instagram", label: "Instagram", example: "https://www.instagram.com/…" },
  { key: "linkedin", label: "LinkedIn", example: "https://www.linkedin.com/company/…" },
  { key: "youtube", label: "YouTube", example: "https://www.youtube.com/@…" },
  { key: "facebook", label: "Facebook", example: "https://www.facebook.com/…" },
  { key: "x", label: "X", example: "https://x.com/…" },
];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export default function WebsiteSettings() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["portal", "website"], queryFn: getWebsiteSettings });
  const [draft, setDraft] = useState<Settings | null>(null);
  const [city, setCity] = useState("");
  const [saving, setSaving] = useState(false);
  const saved = query.data;
  useEffect(() => { if (saved) setDraft(saved); }, [saved]);
  // Only what was changed is sent, so two people editing different things do not undo each other.
  const changes = useMemo(() => (saved && draft ? Object.fromEntries((Object.keys(saved) as (keyof Settings)[]).filter((key) => !same(saved[key], draft[key])).map((key) => [key, draft[key]])) : {}) as Partial<Settings>, [saved, draft]);
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!draft) return <Loading height={360} label="Loading website settings" />;

  const set = (part: Partial<Settings>) => setDraft({ ...draft, ...part });
  const addCity = () => {
    const name = city.replace(/\s+/g, " ").trim();
    if (!name) return;
    if (!draft.nextCities.some((each) => each.toLowerCase() === name.toLowerCase())) set({ nextCities: [...draft.nextCities, name] });
    setCity("");
  };
  const save = async () => {
    setSaving(true);
    try {
      queryClient.setQueryData(["portal", "website"], await saveWebsiteSettings(changes));
      toast.success("Website saved. Visitors see it within a minute or two.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };
  const changed = Object.keys(changes).length > 0;

  return (
    <div className="st-body" data-testid="website-settings">
      <div className="ap-grid" style={{ gap: 16, alignContent: "start" }}>
        <Card title="Cities we go to next" style={{ gap: 12 }}>
          <ul className="st-cities" aria-label="Next cities">
            {draft.nextCities.map((name) => (
              <li key={name}>{name}<button type="button" aria-label={`Remove ${name}`} onClick={() => set({ nextCities: draft.nextCities.filter((each) => each !== name) })}><Icon name="close" /></button></li>
            ))}
            {draft.nextCities.length === 0 ? <li className="is-none">None. The website lists only the cities served now.</li> : null}
          </ul>
          <form className="ap-row" style={{ gap: 8 }} onSubmit={(event) => { event.preventDefault(); addCity(); }}>
            <input className="ap-in" aria-label="Add a city" placeholder="Add a city" maxLength={60} value={city} onChange={(event) => setCity(event.target.value)} />
            <Btn type="submit" icon="add" disabled={!city.trim()}>Add</Btn>
          </form>
          <Note icon="info">Cities we serve now are not typed in anywhere. They come from where approved technicians are based, so a city moves to “served” by itself.</Note>
        </Card>
        <Card title="How people reach us" style={{ gap: 12 }}>
          <div className="ap-field"><label htmlFor="web-email">Email</label><input id="web-email" type="email" value={draft.email} onChange={(event) => set({ email: event.target.value })} /></div>
          <div className="ap-field"><label htmlFor="web-address">Office address</label><textarea id="web-address" value={draft.address} onChange={(event) => set({ address: event.target.value })} /></div>
        </Card>
      </div>
      <Card title="Links" aside="empty ones are not shown" style={{ gap: 12, alignContent: "start" }}>
        {LINKS.map((link) => (
          <div className="ap-field" key={link.key}>
            <label htmlFor={`web-${link.key}`}>{link.label}</label>
            <input id={`web-${link.key}`} type="url" inputMode="url" placeholder={link.example} value={draft[link.key] ?? ""} onChange={(event) => set({ [link.key]: event.target.value.trim() || null })} />
            {link.help ? <small>{link.help}</small> : null}
          </div>
        ))}
      </Card>
      <div className="ap-row" style={{ gridColumn: "1 / -1", justifyContent: "flex-end", gap: 8 }}>
        <Btn disabled={!changed || saving} onClick={() => { if (saved) setDraft(saved); }}>Undo changes</Btn>
        <Btn variant="dark" disabled={!changed || saving} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</Btn>
      </div>
    </div>
  );
}
