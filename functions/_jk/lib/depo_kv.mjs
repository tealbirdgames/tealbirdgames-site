// Workers KV → çekirdeğin depo arayüzü { al, yaz, sil, listele }. Değerler JSON.
// KV sınırlarına göre iki önlem (çekirdek DEĞİŞMEDEN):
//  1) Oyuncu kaydı küçükse (≤ ~1000 bayt) aynı JSON anahtarın "metadata" alanına da yazılır. listele() bunları istek içi önbelleğe alır;
//     /api/liste böylece oyuncu başına ayrı okuma yapmaz (1 "list" işlemi; yoksa 1 list + N okuma olurdu).
//  2) İstek içi önbellek: aynı istekte yazılan/okunan anahtar tekrar KV'ye sorulmaz.
// DİKKAT: KV "sonunda tutarlı"dır (yazılan değer başka konumda 60 sn'ye kadar eski görünebilir). Değerlendirme: KURULUM.md > KV tutarlılığı.
const META_SINIR = 1000, enc = new TextEncoder();
export function kvDeposu(kv) {
  const onb = new Map();                                    // k → değer (nesne) | null (yok)
  const kopya = (v) => (v === null || v === undefined ? null : JSON.parse(JSON.stringify(v)));
  return {
    al: async (k) => { if (onb.has(k)) return kopya(onb.get(k)); const v = (await kv.get(k, "json")) ?? null; onb.set(k, v); return kopya(v); },
    yaz: async (k, v) => {
      const s = JSON.stringify(v), meta = k.startsWith("oyuncu:") && enc.encode(s).length <= META_SINIR ? { metadata: { v: s } } : undefined;
      await kv.put(k, s, meta); onb.set(k, JSON.parse(s));
    },
    sil: async (k) => { await kv.delete(k); onb.set(k, null); },
    listele: async (onek) => {
      const adlar = []; let cursor;
      do {
        const r = await kv.list({ prefix: onek, cursor });
        for (const a of r.keys) { adlar.push(a.name); if (!onb.has(a.name) && a.metadata && typeof a.metadata.v === "string") { try { onb.set(a.name, JSON.parse(a.metadata.v)); } catch { /* bozuk metadata: al() KV'den okur */ } } }
        cursor = r.list_complete ? undefined : r.cursor;
      } while (cursor);
      return adlar;
    }
  };
}
