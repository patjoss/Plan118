import { ebAblage, ebFeatures, ebGebiet } from './dateien.js';
import { ebHole, ebUrl } from './dienste.js';

export const ebWfsPar = n => ({
  SERVICE: 'WFS',
  VERSION: '2.0.0',
  REQUEST: 'GetFeature',
  TYPENAMES: n,
  SRSNAME: 'urn:ogc:def:crs:EPSG::2056',
  BBOX: ebGebiet().join(',') + ',urn:ogc:def:crs:EPSG::2056'
});
// Alle gewählten Ebenen vollständig holen. Liefert der Dienst nur einen Teil, wird weitergeblättert, sonst gibt es eine Meldung.
export async function ebWfsHolen(d, sag = () => {}, abbruch) {
  if (!d.layer?.length || !d.layer[0]) throw new Error('Bitte zuerst die Ebenen laden und wählen.');
  const r = [],
    // Ein Dienst, der gar nicht mehr antwortet, darf nicht ewig warten lassen
    hol = url => ebHole(d, url, AbortSignal.any([AbortSignal.timeout(180_000), ...(abbruch ? [abbruch] : [])]));
  for (const n of d.layer) {
    sag(`${n} wird geholt …`);
    let soll = NaN,
      l = null,
      letzter,
      fm;
    try {
      soll = +(await (await hol(ebUrl(d, { ...ebWfsPar(n), RESULTTYPE: 'hits' }))).text()).match(
        /numberMatched="(\d+)"/
      )?.[1];
    } catch (e) {
      console.warn(e);
    }
    const hole = async (fm, ab) =>
      ebFeatures(
        await (
          await hol(
            ebUrl(d, {
              ...ebWfsPar(n),
              ...(fm ? { OUTPUTFORMAT: fm } : {}),
              ...(ab ? { STARTINDEX: ab, COUNT: Math.max(1, l.length) } : {})
            })
          )
        ).text()
      );
    for (fm of ['application/json', 'geojson', null])
      try {
        const v = await hole(fm);
        if (v.length || !(soll > 0)) {
          l = v;
          break;
        }
      } catch (e) {
        letzter = e;
      }
    if (!l) throw letzter || new Error(`Der WFS liefert zu ${n} keine lesbaren Daten.`);
    if (soll > l.length && l.length) {
      const gleich = f => JSON.stringify([f.id, f.geometry]),
        da = new Set(l.map(gleich));
      for (let erste = l.length, k = erste; k < soll && l.length < soll;) {
        sag(`${n}: ${l.length} von ${soll} …`);
        const v = (await hole(fm, k)).filter(f => !da.has(gleich(f)));
        if (!v.length) break;
        v.forEach(f => {
          da.add(gleich(f));
          l.push(f);
        });
        k += v.length;
      }
    }
    if (soll > l.length)
      throw new Error(
        `Der WFS liefert bei ${n} nur ${l.length} von ${soll} Objekten. Bitte die Daten als GeoPackage laden.`
      );
    if (l.length) r.push({ name: n.replace(/^.*:/, ''), features: l });
  }
  if (!r.length) throw new Error('Der WFS hat in euren Ortschaften keine Objekte geliefert.');
  return ebAblage(r);
}
