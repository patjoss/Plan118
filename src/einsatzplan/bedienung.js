import { Nummern } from '../gemeinsam/nummern.js';
import { einzeln } from '../gemeinsam/einzeln.js';
import { male } from './zeichenflaeche/schirm.js';
import { adressSuche, adressVorschlaege, gwrHolen, gwrZeigen, weitereNehmen } from './adresse.js';
import { anhaengeDazu, anhaengeVereinheitlichen, namenAlle } from './anhangnamen.js';
import { pdfErstellen, pruefen } from './blatt.js';
import { dossier, dossierDatei, epDatei, holeAnhang, holeDatei, ordnerHandle } from './dossier.js';
import { fotosZeigen } from './fotos.js';
import { $, datumCH, el, heute, lauf, melde, neueId } from './grund.js';
import { BASIS } from './grundkarten.js';
import { nutzungName, pvZeigen } from './gwr.js';
import { alleHolen, diensteSpeichern, diensteZeigen } from './hydranten.js';
import { importieren } from './importieren.js';
import { kontakteZeigen } from './kontaktliste.js';
import { nummerFreigeben } from './nummern.js';
import { alarmnetZeigen, dirty, internGeaendert, leererPlan, oeffne, titel } from './plan.js';
import { aktuell, auswahl, hier, gewaehlt, listeLaden, zeige } from './planliste.js';
import { auftragZeigen, istIntern } from './planpruefung.js';
import { GRUPPEN, filterWeg, gefiltert, liste, listeGeaendert, positionZurueck, sichtSetzen } from './plansuche.js';
import { serieAktualisieren, serieGwr, serieKarte, seriendruck } from './serie.js';
import { aenderungenVerwerfen, allesGesichert, entfernteLoeschen, selbst, speichern } from './speichern.js';
import { uebersicht } from './uebersicht.js';
import { uebersichtEinrichten } from '../teile/uebersichtsliste.js';
import { ANSICHT, ansicht } from './uebersichtskarte.js';
import { kartenHoehe, kartenHoeheNeu } from './zeichenflaeche/ansicht.js';
import { hydZeigen, karteStarten } from './zeichenflaeche/karte.js';
import { flaecheVerbinden } from './zeichenflaeche/tastatur.js';
import { zustand } from './zustand.js';
import { epNr } from '../teile/organisation.js';

export function basisZeigen() {
  [...$('basis').children].forEach((b, i) =>
    b.setAttribute('aria-pressed', Object.keys(BASIS)[i] === zustand.doc.karte.basis)
  );
}
// Schliesst den offenen Plan. Liefert false, wenn die Person lieber weiterarbeitet.
// Bis dahin nimmt er keine Eingaben mehr an. Sie gingen bei trägem Speicher sonst verloren.
export const planVerlassen = einzeln(async () => {
  if (!zustand.doc) return true;
  $('v-edit').inert = true;
  try {
    if (!(await allesGesichert())) return false;
    selbst.stopp();
    zustand.geaendert = zustand.druckNeu = false;
    if (zustand.istNeu) await nummerFreigeben().catch(e => console.warn(e));
    else await entfernteLoeschen(zustand.doc.nr, zustand.wegDateien);
    planZu();
    await listeLaden();
    // Wer inzwischen die Einstellungen geöffnet hat, bleibt dort
    if ($('v-einst').hidden) {
      zeige('liste');
      positionZurueck();
    }
    return true;
  } finally {
    $('v-edit').inert = false;
  }
});
export function planZu() {
  zustand.karte?.remove();
  zustand.karte = null;
  zustand.doc = null;
}
let vorUrl;
export function vorschauZeigen(blob, t, wahl = false, hinweis = '') {
  URL.revokeObjectURL(vorUrl);
  $('vor').src = vorUrl = URL.createObjectURL(blob);
  $('vor-titel').textContent = t;
  $('vor-hinweis').textContent = hinweis;
  $('vor-art').hidden = !wahl;
  $('b-pdf').hidden = true;
  melde('');
  if (!$('d-vor').open) $('d-vor').showModal();
}
// Das veröffentlichte PDF, aus der Liste oder aus dem offenen Plan
let vorLaden = planVorschau;
export async function pdfOeffnen(p, paket = localStorage.getItem('vorschau') !== 'ep') {
  const v = p.veroeffentlicht,
    mitDossier = v.dateien.includes(dossierDatei(p.nr));
  melde('PDF wird geöffnet …');
  const datei = await ordnerHandle(v.ordner, false, zustand.ziel)
    .then(d => holeDatei(d, paket && mitDossier ? dossierDatei(p.nr) : epDatei(p.nr)))
    .catch(e => {
      if (e.name === 'NotFoundError') return null;
      throw e;
    });
  if (!datei)
    throw new Error('Das PDF liegt nicht mehr im Veröffentlichungsordner. Bitte den Plan neu veröffentlichen.');
  vorLaden = x => pdfOeffnen(p, x);
  $('vor-ep').setAttribute('aria-pressed', !paket);
  $('vor-paket').setAttribute('aria-pressed', paket);
  vorschauZeigen(
    datei,
    `${epNr(p.nr)} ${p.name}, veröffentlicht am ${datumCH(v.datum)}${aktuell(p) ? '' : ' (seither geändert)'}`,
    mitDossier
  );
}
// Vorschau des offenen Plans: nur der Einsatzplan oder das ganze Paket, auch mit noch nicht gespeicherten Anhängen
async function planVorschau(paket) {
  vorLaden = planVorschau;
  const p = { ...structuredClone(zustand.doc), datum: heute() },
    titel = epNr(p.nr) + ' ' + p.name,
    knoepfe = [$('vor-ep'), $('vor-paket')];
  knoepfe.forEach(b => (b.disabled = true));
  $('b-vorschau').disabled = true;
  try {
    melde(paket ? 'Paket wird erstellt …' : 'Vorschau wird erstellt …');
    const { blob } = await pdfErstellen(p);
    let zeig = blob,
      fehlt = [];
    if (paket) {
      const d = await dossier(p, blob, async n => zustand.neueDateien.get(n) || holeAnhang(zustand.doc, n));
      zeig = d.blob;
      fehlt = d.separat;
    }
    $('vor-ep').setAttribute('aria-pressed', !paket);
    $('vor-paket').setAttribute('aria-pressed', paket);
    vorschauZeigen(zeig, titel, true, fehlt.length ? 'Nicht im Paket enthalten: ' + fehlt.join(', ') : '');
    $('b-pdf').hidden = !(p.veroeffentlicht && hier(p));
  } finally {
    knoepfe.forEach(b => (b.disabled = false));
    $('b-vorschau').disabled = false;
  }
}

export function einrichten() {
  /* ---------- Bedienung ---------- */
  $('basis').append(
    ...Object.entries(BASIS).map(([k, b]) =>
      el(
        'button',
        {
          type: 'button',
          onclick() {
            zustand.doc.karte.basis = k;
            basisZeigen();
            karteStarten();
            dirty();
          }
        },
        b.name
      )
    )
  );

  $('serie-basis').append(...Object.entries(BASIS).map(([k, b]) => el('option', { value: k }, b.name)));
  $('serie-basis').value = 'avf';

  $('suche').oninput = listeGeaendert;

  $('b-filterweg').onclick = filterWeg;

  $('gruppe').append(...Object.entries(GRUPPEN).map(([value, t]) => el('option', { value }, t)));

  $('gruppe').onchange = e => sichtSetzen({ gruppe: e.target.value });

  for (const k of ANSICHT) $('b-als' + k).onclick = () => ansicht(k);

  $('alle').onchange = e => {
    for (const p of gefiltert()) e.target.checked ? gewaehlt.add(p.nr) : gewaehlt.delete(p.nr);
    liste();
  };

  $('b-wahlweg').onclick = () => {
    gewaehlt.clear();
    liste();
  };
  // Nach der Wahl geht das Menü zu
  for (const m of document.querySelectorAll('.aktionsmenu'))
    m.addEventListener('click', e => {
      if (e.target.closest('button')) m.hidePopover();
    });

  uebersichtEinrichten(uebersicht, (blob, titel) => vorschauZeigen(blob, titel));

  $('b-gwr').onclick = lauf(() => gwrHolen(false));

  $('b-dossier').onclick = lauf(() =>
    parent.Huelle.dossier(
      'einsatzplan',
      auswahl().map(p => Nummern.schluessel(p.nr))
    )
  );

  $('b-gwrserie').onclick = lauf(serieGwr);

  $('b-kartenserie').onclick = lauf(serieKarte);

  $('b-aktual').onclick = lauf(serieAktualisieren);

  $('b-druck').onclick = lauf(seriendruck);

  $('p-abbruch').onclick = () => {
    zustand.abbruch = true;
    $('p-abbruch').disabled = true;
  };

  $('d-lauf').oncancel = e => e.preventDefault();

  $('b-anhang').onclick = () => {
    const i = el('input', { type: 'file', multiple: true });
    i.onchange = lauf(async () => anhaengeDazu([...i.files]));
    i.click();
  };

  {
    const z = document.querySelector('[data-karte=anhaenge]'),
      an = v => z.classList.toggle('zieht', v);
    z.ondragover = e => {
      e.preventDefault();
      an(true);
    };
    z.ondragleave = e => {
      if (!z.contains(e.relatedTarget)) an(false);
    };
    z.ondrop = lauf(async e => {
      e.preventDefault();
      an(false);
      anhaengeDazu([...e.dataTransfer.files]);
    });
  }

  $('b-neu').onclick = () => oeffne(leererPlan(), true);
  $('b-import').onclick = importieren;

  $('b-zurueck').onclick = lauf(planVerlassen);

  $('form').onsubmit = e => e.preventDefault();

  {
    const n = $('form').elements.name;
    n.onfocus = () => {
      if (n.value && n.value === nutzungName(zustand.doc)) n.select();
    };
    n.onblur = () => {
      if (zustand.doc && !n.value.trim() && nutzungName(zustand.doc)) {
        n.value = zustand.doc.name = nutzungName(zustand.doc);
        titel();
        dirty();
      }
    };
  }

  $('form').oninput = e => {
    const n = e.target.name;
    if (!n) return;
    if (n === 'nr') {
      zustand.nrAuto = false;
      dirty();
      return;
    }
    zustand.doc[n] = e.target.value;
    if (istIntern(n)) {
      internGeaendert();
      auftragZeigen();
    } else dirty();
    if (['name', 'schluesselrohr'].includes(n)) titel();
    if (n === 'erdgas') gwrZeigen();
    if (n === 'pv') pvZeigen();
    if (n === 'bma' || n === 'spa') alarmnetZeigen();
    if (['sofort', 'hinweise', 'schluesselrohr'].includes(n)) kartenHoehe();
  };

  $('adresse').oninput = adressSuche;

  $('adresse2').oninput = () => adressVorschlaege($('adresse2'), $('treffer2'), weitereNehmen);

  $('b-kontakt').onclick = () => {
    zustand.doc.kontakte.push({});
    kontakteZeigen();
    $('kontakte').lastChild.querySelector('input').focus();
    dirty();
  };

  $('b-namen').onclick = lauf(anhaengeVereinheitlichen);

  $('b-namenalle').onclick = lauf(namenAlle);

  $('rohrtitel').oninput = e => {
    zustand.doc.rohrTitel = e.target.value;
    dirty();
  };

  $('b-rohr').onclick = () => {
    zustand.doc.rohre.push({ titel: '', fotos: [null, null] });
    fotosZeigen();
    kartenHoeheNeu();
    dirty();
    $('rohre').querySelector('.rohr:last-child input').focus();
  };

  $('b-infobild').onclick = () => {
    zustand.doc.infobilder.push({ titel: '', text: '', foto: null });
    fotosZeigen();
    dirty();
    $('infobilder').querySelector('.infobild:last-child input').focus();
  };

  $('hausnr').onchange = e => {
    zustand.doc.karte.hausnummern = e.target.checked;
    hydZeigen();
    dirty();
  };

  $('parz').onchange = e => {
    zustand.doc.karte.parzellen = e.target.checked;
    male();
    dirty();
  };

  $('hydr').onchange = e => {
    zustand.doc.karte.hydranten = e.target.checked;
    hydZeigen();
    dirty();
    if (e.target.checked && !zustand.hydranten.length)
      melde('Noch keine Hydranten geladen. Das geht unter Einstellungen.');
  };

  flaecheVerbinden();

  $('b-vorschau').onclick = lauf(async () => {
    pruefen(zustand.doc);
    await planVorschau(localStorage.getItem('vorschau') !== 'ep');
  });

  $('vor-ep').onclick = lauf(() => {
    localStorage.setItem('vorschau', 'ep');
    return vorLaden(false);
  });

  $('vor-paket').onclick = lauf(() => {
    localStorage.setItem('vorschau', 'paket');
    return vorLaden(true);
  });

  $('b-pdf').onclick = lauf(() => pdfOeffnen(zustand.doc));
  $('b-vzu').onclick = () => $('d-vor').close();

  $('b-speichern').onclick = lauf(() => selbst.exklusiv(() => speichern(true)));

  addEventListener('pointerdown', e => {
    if (!$('ebenenfeld').contains(e.target)) $('ebenenfeld').open = false;
  });
  $('b-verwerfen').onclick = lauf(aenderungenVerwerfen);

  addEventListener('keydown', e => {
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === 's' &&
      zustand.doc &&
      !document.querySelector('dialog[open]')
    ) {
      e.preventDefault();
      selbst.jetzt();
    }
  });

  $('b-dienst').onclick = () => {
    zustand.dienste.push({ id: neueId(), name: '', url: '', layer: '', user: '', pass: '' });
    diensteZeigen();
    $('e-dienste').lastChild.querySelector('input').focus();
  };

  $('b-allehyd').onclick = lauf(alleHolen);

  $('b-dspeichern').onclick = lauf(async () => {
    await diensteSpeichern();
    melde('Gespeichert.');
  });
}
