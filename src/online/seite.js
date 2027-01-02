/* Online-Paket von Plan118: entschlüsselt die Pläne im Browser. Der Server sieht nur unlesbare Dateien und nie das Kennwort. */
(() => {
  const $ = id => document.getElementById(id),
    { el } = Blatt,
    SCHLUESSEL = 'plan118-' + location.pathname,
    FASSUNG = new URL(document.currentScript.src).searchParams.get('v');
  let key = null,
    V = null,
    P = null, // paket.json, zu dem V gehört
    lokal = false, // vom Gerät, weil kein Internet da ist
    karte = null,
    art = '',
    ansicht = 'liste',
    lagen = [];
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
    falte = t =>
      (t || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
  async function hol(n, signal) {
    const r = await fetch(n, { signal, cache: n === 'paket.json' ? 'no-store' : 'default' }).catch(() => {
      throw new Error('Keine Verbindung zum Internet, und auf diesem Gerät ist das nicht gespeichert.');
    });
    if (!r.ok)
      throw new Error(
        r.status === 404
          ? 'Eine Datei fehlt auf dem Server. Bitte alle Dateien aus dem ZIP hochladen.'
          : 'Der Server antwortet mit Fehler ' + r.status + '.'
      );
    return r;
  }
  // Liest stückweise, damit sich zeigen lässt, wie weit es ist. Gepackt übertragene Dateien nennen ihre Grösse nicht.
  async function lesen(r, melden) {
    const ganz = r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length') || 0,
      teile = [],
      leser = r.body.getReader();
    let ist = 0;
    for (;;) {
      const { done, value } = await leser.read().catch(() => {
        throw new Error('Die Verbindung wurde unterbrochen.');
      });
      if (done) break;
      teile.push(value);
      melden((ist += value.length), ganz);
    }
    return new Uint8Array(await new Blob(teile).arrayBuffer());
  }
  async function auf(n, k = key, { melden = () => {}, signal } = {}) {
    const b = await lesen(await hol(n, signal), melden);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, k, b.subarray(12));
  }
  const json = async (n, wie) => JSON.parse(new TextDecoder().decode(await auf(n, key, wie)));
  /* Zeigt, dass geladen wird und wie weit es ist. Kommt lange nichts an, sagt es das und bietet einen neuen Versuch an. */
  const STILL = 8000;
  function ladebild(was, nochmals, e = el('div')) {
    const flamme = document.querySelector('footer.absender svg').cloneNode(true),
      text = el('b', {}, was),
      zusatz = el('span'),
      balken = el('i'),
      neu = el('button', { type: 'button', className: 'knopf', hidden: true, onclick: nochmals }, 'Nochmals versuchen');
    e.className = 'ladebild';
    e.setAttribute('role', 'status');
    e.replaceChildren(flamme, text, el('div', { className: 'balken' }, balken), zusatz, neu);
    let uhr;
    const still = () => {
        clearTimeout(uhr);
        uhr = setTimeout(() => {
          zusatz.textContent = 'Die Verbindung ist schwach. Es wird weiter versucht.';
          neu.hidden = !nochmals;
        }, STILL);
      },
      mb = b => (b / 1e6).toFixed(1);
    still();
    return {
      e,
      melden(ist, ganz) {
        still();
        neu.hidden = true;
        balken.style.width = ganz ? Math.min(100, (ist / ganz) * 100) + '%' : '';
        zusatz.textContent = ist < 1e5 && ganz < 1e6 ? '' : ganz ? `${mb(ist)} von ${mb(ganz)} MB` : `${mb(ist)} MB`;
      },
      fehler(t) {
        clearTimeout(uhr);
        e.classList.add('fehler');
        text.textContent = t;
        zusatz.textContent = '';
        neu.hidden = !nochmals;
      },
      weg() {
        clearTimeout(uhr);
        e.remove();
      }
    };
  }
  async function ableiten(kw, p) {
    const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(kw.normalize('NFC')), 'PBKDF2', false, [
      'deriveKey'
    ]);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: b64(p.salz), iterations: p.runden },
      roh,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }
  /* «Angemeldet bleiben»: Der Schlüssel liegt so im Browser, dass ihn auch ein Programm auf dieser Seite nur benutzen, aber nicht auslesen kann.
     Wird die Seite lange nicht geöffnet, verfällt er. Jedes Öffnen verlängert, damit im Einsatz niemand unerwartet vor dem Kennwort steht. */
  const TAGE = 180;
  const speicher = (art, tun) =>
    Promise.race([
      new Promise((ja, nein) => {
        const o = indexedDB.open('plan118', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('anmeldung');
        o.onerror = () => nein(o.error);
        o.onsuccess = () => {
          const t = o.result.transaction('anmeldung', art),
            r = tun(t.objectStore('anmeldung'));
          t.oncomplete = () => {
            o.result.close();
            ja(r.result);
          };
          t.onabort = () => {
            o.result.close();
            nein(t.error);
          };
        };
      }),
      new Promise((_, nein) => setTimeout(nein, 3000, new Error('Der Speicher des Browsers antwortet nicht.')))
    ]);
  const Anmeldung = {
    merken: k => speicher('readwrite', s => s.put({ k, zuletzt: Date.now() }, SCHLUESSEL)),
    async vergessen() {
      try {
        localStorage.removeItem(SCHLUESSEL);
        await speicher('readwrite', s => s.delete(SCHLUESSEL));
      } catch {
        /* privater Modus */
      }
    },
    // Liefert { k } oder { abgelaufen: true } oder nichts
    async lesen() {
      try {
        // Bis 0.48 lag der Schlüssel lesbar im localStorage. Er zieht um, niemand muss sich neu anmelden.
        const alt = localStorage.getItem(SCHLUESSEL);
        if (alt) {
          const k = await crypto.subtle.importKey('raw', b64(alt), 'AES-GCM', false, ['decrypt']);
          await Anmeldung.merken(k).then(
            () => localStorage.removeItem(SCHLUESSEL),
            e => console.warn(e)
          );
          return { k };
        }
        const g = await speicher('readonly', s => s.get(SCHLUESSEL));
        if (!g) return null;
        if (Date.now() - g.zuletzt < TAGE * 864e5) return g;
        await Anmeldung.vergessen();
        return { abgelaufen: true };
      } catch (e) {
        console.warn(e);
        return null;
      }
    }
  };
  async function oeffnen(k, p, wie) {
    const d = await auf(p.verzeichnis, k, wie);
    await Offline.lesen().catch(e => console.warn(e));
    key = k;
    P = p;
    V = JSON.parse(new TextDecoder().decode(d));
    zeigen();
    pflegen();
  }
  /* Browser behalten Dateien einer Webseite. Nach dem Austauschen eines Pakets träfe sonst eine alte Seite auf neue Pläne.
     Darum trägt jede Datei die Fassung in der Adresse, und paket.json sagt, welche gilt. */
  async function paket() {
    const r = await hol('paket.json'),
      p = await r.json();
    lokal = r.headers.get('x-plan118') === 'lokal';
    if (p.fassung === FASSUNG) return p;
    if (lokal) throw new Error('Die Verbindung ist zu schwach. Bitte nochmals versuchen.');
    const merker = SCHLUESSEL + '-neu';
    if (sessionStorage.getItem(merker) !== p.fassung) {
      sessionStorage.setItem(merker, p.fassung);
      await fetch(location.pathname, { cache: 'reload' });
      location.reload();
      await new Promise(() => {});
    }
    throw new Error(
      'Auf dem Webserver liegen Dateien aus verschiedenen Paketen. Bitte alle Dateien aus dem ZIP hochladen.'
    );
  }

  $('tor').onsubmit = async e => {
    e.preventDefault();
    const t = $('tor-text'),
      b = e.target.querySelector('button');
    b.disabled = true;
    t.textContent = 'Wird geöffnet …';
    try {
      const p = await paket(),
        k = await ableiten($('kw').value, p);
      try {
        await oeffnen(k, p);
      } catch (x) {
        if (x.name !== 'OperationError') throw x;
        t.textContent = 'Das Kennwort stimmt nicht.';
        return;
      }
      if ($('merken').checked)
        try {
          await Anmeldung.merken(k);
        } catch {
          /* privater Modus */
        }
      $('kw').value = '';
      t.textContent = '';
    } catch (x) {
      t.textContent = x.message;
    } finally {
      b.disabled = false;
    }
  };
  $('aus').onclick = async () => {
    await Anmeldung.vergessen();
    location.hash = '';
    location.reload();
  };

  function zeigen() {
    $('tor').hidden = true;
    $('innen').hidden = false;
    document.title = V.org;
    $('neu').hidden = true;
    $('logo').hidden = !V.logo;
    if (V.logo) $('logo').src = V.logo;
    document.documentElement.style.setProperty('--farbe', V.farbe);
    document.documentElement.style.setProperty('--auf-farbe', V.aufFarbe);
    const arten = [...new Set(V.l.filter(x => !x.bis).map(x => x.gruppe))];
    if (arten.length > 1)
      $('arten').replaceChildren(
        ...['', ...arten].map(a =>
          el(
            'button',
            {
              type: 'button',
              ariaPressed: String(a === art),
              onclick() {
                art = a;
                for (const b of $('arten').children) b.ariaPressed = String(b === this);
                if (location.hash) location.hash = '';
                malen();
              }
            },
            a || 'Alle'
          )
        )
      );
    appKnopf();
    einladen();
    weg();
  }
  // Die Adresse nennt die Nummer des Plans. So zeigt sie nach einem neuen Paket nicht plötzlich einen anderen.
  /* Adresse eines Eintrags: seine Nummer. Waldbrandkarten und Hochwasserpläne tragen alle dieselbe, dort gehört der Name dazu.
     Einmal gerechnet pro Paket. */
  let adressen = null;
  function adr(i) {
    if (adressen?.von !== V) {
      const nummern = V.l.map(x => x.nr), // ohne Map.groupBy, das ältere iPhones nicht kennen
        einmal = n => n && nummern.indexOf(n) === nummern.lastIndexOf(n),
        l = V.l.map(x => (einmal(x.nr) ? x.nr : [x.nr, x.name].filter(Boolean).join(' ')));
      adressen = { von: V, l: l.map((a, k) => encodeURIComponent(l.indexOf(a) === k ? a : `${a} (${k})`)) };
    }
    return adressen.l[i];
  }
  const standText = () => 'Stand ' + V.stand + (lokal ? ', offline' : '');
  /* ---------- Strassen ----------
     Die Adresse sagt mehr als zwanzigmal «Einfamilienhaus». Darum steht sie bei Einsatzplänen gross und der Name klein. */
  const mitAdresse = x => x.gruppe === 'Einsatzpläne' && !!x.adresse,
    titelVon = x => (mitAdresse(x) ? x.adresse : x.name),
    strasse = x => (mitAdresse(x) ? x.adresse.match(/^(\p{L}.*?)\s+\d/u)?.[1] || x.adresse : ''),
    // Namen, die nur die Art des Hauses nennen, treten zurück
    alltag = n => /^(efh|mfh|((ein|zwei|drei|mehr)familien|wohn)h(aus|äuser))$/i.test((n || '').trim());
  const anrede = x =>
    mitAdresse(x)
      ? { titel: x.adresse, unter: [x.name === x.adresse ? '' : x.name, x.ort].filter(Boolean).join(', ') }
      : // Der Name des Abschnitts sagt hier nichts Neues
        { titel: x.name, unter: x.ort === x.gruppe ? x.adresse || '' : [x.adresse, x.ort].filter(Boolean).join(', ') };
  // Im Plan bleibt vom Kopf nur, was zurück zur Übersicht führt, und welcher Plan offen ist
  function kopf(x) {
    const imPlan = !!x;
    $('innen').classList.toggle('implan', imPlan);
    $('org').textContent = imPlan ? titelVon(x) : V.org;
    $('stand').textContent = imPlan ? x.nr : standText();
    $('heim').title = $('heim').ariaLabel = imPlan ? 'Zur Übersicht' : 'Nach oben';
    hoehe();
  }
  $('heim').onclick = () => {
    if (location.hash) location.hash = '';
    else scrollTo(0, 0);
  };
  const hoehe = () => {
    const w = document.documentElement.style,
      marke = $('oben').querySelector('.marke');
    w.setProperty('--oben', $('oben').offsetHeight + 'px');
    // Am Handy rollt die Zeile mit dem Namen weg, Suche und Auswahl bleiben stehen
    w.setProperty('--weg', marke.offsetHeight + (parseFloat(getComputedStyle(marke).marginBottom) || 0) + 'px');
  };
  addEventListener('resize', hoehe);
  const treffer = () => {
    const w = falte($('suche').value).split(/\s+/).filter(Boolean);
    return V.l
      .map((x, i) => [x, i])
      .filter(
        ([x]) =>
          !x.bis &&
          (!art || x.gruppe === art) &&
          w.every(q => falte([x.nr, x.name, x.adresse, x.gruppe].join(' ')).includes(q))
      );
  };
  /* ---------- Einsatzinformationen ----------
     Sperrungen und Baustellen erscheinen nur in ihrem Zeitraum. Das prüft die Seite selbst, auch ohne Internet und ohne neues Paket. */
  // Sperrungen gelten nach Schweizer Zeit, auch wenn das Handy anders eingestellt ist
  const jetzt = () => new Date().toLocaleString('sv', { timeZone: 'Europe/Zurich' }).slice(0, 16).replace(' ', 'T'),
    geltende = plan => {
      const t = jetzt();
      return V.l
        .map((x, i) => [x, i])
        .filter(([x]) => x.bis && x.ab <= t && t <= x.bis && (!plan || x.plaene.includes(plan.nr)));
    },
    bisText = t =>
      `${new Date(t).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'long' })}, ${t.slice(11).replace(':', '.')} Uhr`,
    achtung = plan =>
      geltende(plan).map(([x, i]) =>
        el(
          'button',
          {
            type: 'button',
            className: 'achtung',
            onclick() {
              location.hash = adr(i);
            }
          },
          el('small', {}, 'Bis ' + bisText(x.bis)),
          el('b', {}, x.name),
          el('span', {}, [x.adresse, x.kurz].filter(Boolean).join(' · '))
        )
      );
  let gezeigteHinweise = '';
  const merkeHinweise = () =>
    (gezeigteHinweise = geltende()
      .map(([x]) => x.nr)
      .join());
  function sperrenMalen() {
    if (!karte?.getSource('sperren')) return;
    karte.getSource('sperren').setData({
      type: 'FeatureCollection',
      features: geltende().flatMap(([x, i]) =>
        x.formen.map(f => ({
          type: 'Feature',
          properties: { farbe: f.farbe, i },
          geometry: f.flaeche
            ? { type: 'Polygon', coordinates: [[...f.g, f.g[0]]] }
            : { type: 'LineString', coordinates: f.g }
        }))
      )
    });
  }
  // Gewässer, Strassen und Gebäude, die ein Konzept oder eine Karte hervorhebt
  function formenMalen(l) {
    karte?.getSource('formen')?.setData({
      type: 'FeatureCollection',
      features: l
        .flatMap(([x, i]) => (x.form || []).map(f => [f, i]))
        .map(([f, i]) => ({ type: 'Feature', properties: { farbe: f.farbe || V.farbe, i }, geometry: f.g }))
    });
  }
  const oeffnenKnopf = i =>
    el(
      'button',
      {
        type: 'button',
        className: 'knopf',
        onclick() {
          location.hash = adr(i);
        }
      },
      'Öffnen'
    );
  // Sperrungen, Baustellen und Hervorgehobenes unter dem Finger, mit etwas Spielraum um dünne Linien
  const FINGER = 14,
    getroffen = ({ point: { x, y }, originalEvent: e }) => {
      const ebenen = ['sperren-l', 'sperren-f', 'formen-l', 'formen-f'].filter(n => karte.getLayer(n));
      if (!ebenen.length || e.target.closest?.('.punkt, .ich, .maplibregl-popup')) return [];
      const feld = [
        [x - FINGER, y - FINGER],
        [x + FINGER, y + FINGER]
      ];
      return [...new Set(karte.queryRenderedFeatures(feld, { layers: ebenen }).map(f => f.properties.i))];
    };
  function formAntippen(e) {
    const l = getroffen(e);
    if (!l.length) return;
    new maplibregl.Popup({ offset: 8 })
      .setLngLat(e.lngLat)
      .setDOMContent(
        el(
          'div',
          {},
          ...l.map(i => {
            const x = V.l[i];
            return el(
              'div',
              { className: 'stelle' },
              el('b', {}, x.name),
              x.adresse && el('div', {}, x.adresse),
              x.bis && el('div', {}, 'Bis ' + bisText(x.bis)),
              x.bis && x.kurz && el('div', {}, x.kurz),
              oeffnenKnopf(i)
            );
          })
        )
      )
      .addTo(karte);
  }
  setInterval(() => {
    if (
      !V ||
      document.hidden ||
      geltende()
        .map(([x]) => x.nr)
        .join() === gezeigteHinweise
    )
      return;
    merkeHinweise();
    if (!location.hash.slice(1)) malen();
    else
      for (const h of document.querySelectorAll('[data-hinweise]'))
        h.replaceChildren(...achtung({ nr: h.dataset.hinweise }));
    sperrenMalen();
  }, 30000);

  // Am Computer und auf dem Tablet stehen Liste und Karte nebeneinander
  const istBreit = () => Blatt.breite() > 700;
  let breit = istBreit();
  addEventListener('resize', () => {
    if (breit === istBreit()) return;
    breit = !breit;
    if (V && !location.hash.slice(1)) malen();
  });
  function malen() {
    const l = treffer();
    const beide = breit,
      geteilt = !beide && ansicht === 'nah';
    kopf();
    $('innen').classList.toggle('nah', geteilt);
    $('innen').classList.toggle('nurliste', !beide && ansicht === 'liste');
    $('innen').classList.toggle('beide', beide);
    $('liste').hidden = !beide && !geteilt && ansicht !== 'liste';
    $('karte').hidden = !beide && !geteilt && ansicht !== 'karte';
    $('einzeln').hidden = true;
    for (const b of $('ansicht').children) b.ariaPressed = String(b.dataset.a === ansicht);
    hoehe(); // am Computer ist der Kopf niedriger
    if (!$('karte').hidden) karteMalen(l);
    if (!$('liste').hidden) listeMalen(l);
  }
  function symbol(gruppe) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', gruppe);
    s.innerHTML = V.symbole[gruppe] || ''; // feste Zeichnungen aus dem Programm, kein eingegebener Text
    return s;
  }
  // Einsatzpläne sind an der Adresse zu erkennen, alles andere trägt sein Zeichen
  const zeile = (x, i, dazu, weit) => {
    const titel = titelVon(x),
      name = titel === x.name ? '' : x.name;
    return el(
      'button',
      {
        type: 'button',
        className: 'eintrag',
        onclick() {
          location.hash = adr(i);
        }
      },
      mitAdresse(x) ? null : symbol(x.gruppe),
      el(
        'div',
        {},
        el('b', {}, titel, dazu.has(x.nr) ? el('em', { className: 'marker' }, 'Hinweis') : null),
        el(
          'span',
          {},
          name ? el(alltag(name) ? 'span' : 'strong', {}, name) : mitAdresse(x) ? '' : x.adresse || '',
          (name || (!mitAdresse(x) && x.adresse)) && x.nr ? ' · ' : '',
          el('span', { className: 'nummer' }, x.nr)
        )
      ),
      weit ? el('span', { className: 'weit' }, weit) : null
    );
  };
  /* Ein Eintrag pro Strasse, aufklappen zeigt ihre Adressen. Wenige Treffer stehen offen da. Was jemand selbst
     auf- oder zuklappt, bleibt so, auch nach dem Blick in einen Plan. */
  const WENIGE = 12,
    geklappt = new Map(),
    klapper = name => $('suche').value.trim() + '|' + name,
    klappteil = (klasse, name, offen, kopf, ...k) => {
      const d = el(
        'details',
        { className: klasse, open: geklappt.get(klapper(name)) ?? offen },
        el(
          'summary',
          {
            onclick() {
              geklappt.set(klapper(name), !d.open);
              hervorheben();
            }
          },
          ...kopf
        ),
        ...k
      );
      return d;
    },
    strassenname = (ort, s) => ort + '|' + s;
  function strassen(l, betroffen, offen) {
    const m = new Map(); // ohne Map.groupBy, das ältere iPhones nicht kennen
    for (const z of l) {
      const s = strasse(z[0]) || '#' + z[1];
      m.set(s, [...(m.get(s) || []), z]);
    }
    return [...m].map(([s, h]) =>
      h.length === 1
        ? zeile(...h[0], betroffen)
        : klappteil(
            'strasse',
            strassenname(h[0][0].ort, s),
            offen,
            [
              el(
                'div',
                {},
                el(
                  'b',
                  {},
                  s,
                  h.some(([x]) => betroffen.has(x.nr)) ? el('em', { className: 'marker' }, 'Hinweis') : null
                ),
                el(
                  'span',
                  { className: 'hausnummern' },
                  'Nr. ' +
                    h
                      .map(([x]) => x.adresse.slice(s.length).trim())
                      .filter(Boolean)
                      .join(' · ')
                )
              ),
              el('span', { className: 'zahl', ariaLabel: `${h.length} Pläne` }, String(h.length))
            ],
            ...h.map(([x, i]) => zeile(x, i, betroffen))
          )
    );
  }
  // Neben der Karte leuchten die Häuser der aufgeklappten Strassen, die anderen treten zurück
  function hervorheben() {
    const gewaehlt = ([x]) => geklappt.get(klapper(strassenname(x.ort, strasse(x)))) && mitAdresse(x),
      an = breit && !hier && lagen.some(m => gewaehlt([V.l[m.plan]]));
    for (const m of lagen) {
      const ja = an && gewaehlt([V.l[m.plan]]);
      m.getElement().classList.toggle('gewaehlt', !!ja);
      m.getElement().classList.toggle('matt', an && !ja);
    }
  }
  // Neben der Karte zeigt die Liste nur, was im Ausschnitt liegt. Einträge ohne Lage stehen da, solange alles zu sehen ist.
  function listeMalen(alle) {
    if (hier) return naheListe(alle);
    const b = breit && karte?.getBounds(),
      mitLage = alle.filter(([x]) => x.pos),
      sichtbar = b ? mitLage.filter(([x]) => b.contains(x.pos)) : mitLage,
      l = sichtbar.length === mitLage.length ? alle : sichtbar,
      orte = [],
      anzahl = n => `${n} ${n === 1 ? 'Plan' : 'Pläne'}`;
    for (const z of l)
      if (orte.at(-1)?.[0] === z[0].ort) orte.at(-1)[1].push(z);
      else orte.push([z[0].ort, [z]]);
    merkeHinweise();
    const betroffen = new Set(geltende().flatMap(([x]) => x.plaene));
    $('liste').replaceChildren(
      ...achtung(),
      ...(l === alle
        ? []
        : [
            el(
              'div',
              { className: 'ausschnitt', role: 'status' },
              el('span', {}, `${l.length} von ${alle.length} im Kartenausschnitt`),
              el('button', { type: 'button', onclick: () => alleZeigen(mitLage) }, 'Alle zeigen')
            )
          ]),
      ...orte.map(([ort, o]) => {
        const plz = ort.match(/^(\d{4}) (.+)$/);
        return klappteil(
          'ortschaft',
          ort,
          true,
          [
            el('h2', {}, plz ? plz[2] : ort),
            el('span', {}, plz ? `${plz[1]} · ${anzahl(o.length)}` : String(o.length))
          ],
          ...strassen(o, betroffen, l.length <= WENIGE || !!$('suche').value.trim())
        );
      }),
      ...(alle.length ? [] : [el('p', {}, 'Nichts gefunden.')])
    );
  }
  /* ---------- In der Nähe ----------
     Der Standort bleibt auf dem Gerät. Die Karte folgt ihm, bis jemand sie selbst verschiebt. */
  const UMKREIS = 60, // Meter: rund 120 m Durchmesser. Weiter weg zeigt die Basiskarte am Handy keine Hausnummern mehr.
    NAECHSTE = 10;
  let hier = null, // { pos: [lon, lat], genau: Meter }
    wache = null,
    folgen = false,
    ich = null;
  const meter = ([a, b], [c, d]) => {
      const q = Math.cos(((b + d) * Math.PI) / 360);
      return Math.hypot((c - a) * q, d - b) * 111195;
    },
    distanz = m =>
      m < 1000 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`,
    nachDistanz = l =>
      l
        .filter(([x]) => x.pos)
        .map(([x, i]) => [x, i, meter(hier.pos, x.pos)])
        .sort((a, b) => a[2] - b[2]),
    nahText = t => {
      $('nah-text').textContent = t;
      $('nah-text').hidden = !t;
      hoehe();
    };
  function naheListe(alle) {
    const l = nachDistanz(alle);
    merkeHinweise();
    const betroffen = new Set(geltende().flatMap(([x]) => x.plaene));
    $('liste').replaceChildren(
      el(
        'div',
        { className: 'ausschnitt', role: 'status' },
        el('span', {}, `In der Nähe, Standort auf ${distanz(hier.genau)} genau`),
        el('button', { type: 'button', onclick: nahAus }, 'Alle zeigen')
      ),
      ...l.slice(0, NAECHSTE).map(([x, i, m]) => zeile(x, i, betroffen, distanz(m))),
      ...(l.length ? [] : [el('p', {}, 'Nichts gefunden.')]),
      ...achtung()
    );
  }
  // Der nächste Plan ist immer mit im Bild, auch wenn er weiter weg liegt
  function hierhin() {
    const naechster = nachDistanz(treffer())[0]?.[2] || 0,
      r = Math.max(UMKREIS, naechster * 1.15),
      [x, y] = hier.pos,
      b = r / 111195,
      a = b / Math.cos((y * Math.PI) / 180);
    karte.fitBounds(
      [
        [x - a, y - b],
        [x + a, y + b]
      ],
      { padding: 8, duration: 0 }
    );
  }
  function ichMalen() {
    if (!hier) {
      ich?.remove();
      ich = null;
      return;
    }
    ich ??= new maplibregl.Marker({ element: el('div', { className: 'ich', title: 'Dein Standort' }) })
      .setLngLat(hier.pos)
      .addTo(karte);
    ich.setLngLat(hier.pos);
  }
  const ortFehler = f =>
    f.code === f.PERMISSION_DENIED
      ? 'Der Standort ist gesperrt. Bitte in den Einstellungen des Browsers für diese Seite erlauben.'
      : 'Der Standort lässt sich gerade nicht bestimmen. Bitte im Freien nochmals versuchen.';
  function nahAus() {
    if (wache !== null) navigator.geolocation.clearWatch(wache);
    wache = hier = null;
    folgen = false;
    $('nah').ariaPressed = 'false';
    if (ansicht === 'nah') ansicht = 'liste';
    nahText('');
    gezeigt = null;
    if (karte) ichMalen();
    if (!location.hash.slice(1)) malen();
  }
  function nahAn() {
    folgen = true;
    ansicht = 'nah';
    $('nah').ariaPressed = 'true';
    if (hier) return malen();
    if (wache !== null) return;
    nahText('Standort wird gesucht …');
    wache = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        const neu = [c.longitude, c.latitude],
          bewegt = !hier || meter(hier.pos, neu) > 5 || Math.abs(hier.genau - c.accuracy) > 10;
        if (!bewegt) return;
        hier = { pos: neu, genau: c.accuracy };
        nahText('');
        if (!location.hash.slice(1)) malen();
      },
      f => {
        // Ein kurzer Unterbruch unterwegs ändert nichts, solange schon ein Standort da ist
        if (hier && f.code !== f.PERMISSION_DENIED) return;
        nahAus();
        nahText(ortFehler(f));
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );
  }
  $('nah').hidden = !navigator.geolocation;
  $('nah').onclick = () => (wache !== null && folgen && ansicht === 'nah' ? nahAus() : nahAn());

  const BASISKARTE = 'https://vectortiles.geo.admin.ch/styles/ch.swisstopo.basemap.vt/style.json',
    LANDESKARTE = {
      version: 8,
      sources: {
        k: {
          type: 'raster',
          tiles: ['https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg'],
          tileSize: 256,
          maxzoom: 18
        }
      },
      layers: [{ id: 'k', type: 'raster', source: 'k' }]
    };
  /* ---------- AV farbig ----------
     Kommt auf Wunsch über die Basiskarte. Das alte Bild bleibt liegen, bis das neue da ist. Von weitem genügt die Basiskarte. */
  let grund = 'basis',
    avBild = 0,
    avAbbruch = null,
    avZeit = 0;
  const avText = t => {
    $('grund-text').textContent = t;
    $('grund-text').hidden = !t;
  };
  const avWeg = n => {
    if (karte.getLayer('av' + n)) karte.removeLayer('av' + n);
    if (karte.getSource('av' + n)) karte.removeSource('av' + n);
  };
  async function avZeigen() {
    avAbbruch?.abort();
    const a = (avAbbruch = new AbortController());
    if (grund !== 'avf') {
      avWeg(avBild);
      avText('');
      return;
    }
    avText('Karte wird geladen …');
    try {
      const r = await AvFarbig.zeichnen(
        karte.getBounds(),
        karte.getContainer().clientWidth,
        V.l.flatMap(x => x.haus || []),
        a.signal
      );
      if (a.signal.aborted) return;
      const alt = avBild;
      if (r) {
        avBild++;
        karte.addSource('av' + avBild, { type: 'canvas', canvas: r.bild, coordinates: r.ecken, animate: false });
        karte.addLayer(
          {
            id: 'av' + avBild,
            type: 'raster',
            source: 'av' + avBild,
            paint: { 'raster-fade-duration': 0 }
          },
          karte.getLayer('formen-f') ? 'formen-f' : undefined
        );
      }
      avWeg(alt);
      avText(r ? '' : 'Für «AV farbig» näher heranzoomen');
    } catch (e) {
      if (a.signal.aborted) return;
      console.warn(e);
      avWeg(avBild);
      avText('«AV farbig» lädt nicht. Hier steht die Basiskarte.');
    }
  }
  const avBald = () => {
    clearTimeout(avZeit);
    avZeit = setTimeout(avZeigen, 250);
  };
  for (const b of $('grund').querySelectorAll('button'))
    b.onclick = () => {
      grund = b.dataset.k;
      for (const k of $('grund').querySelectorAll('button')) k.ariaPressed = String(k === b);
      avBald();
    };
  // Einsatzpläne sind Punkte, Konzepte und Karten tragen ein Zeichen
  function marke(x) {
    const b = el('button', { type: 'button', className: 'punkt', ariaLabel: titelVon(x) });
    if (x.farbe) {
      b.style.background = x.farbe;
      b.style.setProperty('--auf-farbe', x.auf);
    }
    if (!x.zeichen) return b;
    const NS = 'http://www.w3.org/2000/svg',
      s = document.createElementNS(NS, 'svg'),
      p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    p.setAttribute('d', x.zeichen);
    s.append(p);
    b.append(s);
    b.classList.add('zeichen');
    return b;
  }
  function alleZeigen(da) {
    const b = new maplibregl.LngLatBounds();
    for (const [x] of da) b.extend(x.pos);
    karte.fitBounds(b, { padding: breit ? 60 : 28, maxZoom: 16, duration: 0 });
  }
  let gezeigt = null; // Suche und Auswahl, für die der Ausschnitt gilt
  function karteMalen(l) {
    hoehe();
    const da = l.filter(([x]) => x.pos);
    if (!karte) {
      karte = new maplibregl.Map({
        container: 'karte',
        attributionControl: { compact: false, customAttribution: '© swisstopo | Amtliche Vermessung: © Kantone' },
        dragRotate: false,
        pitchWithRotate: false,
        center: [8.23, 46.8],
        zoom: 7,
        maxZoom: 20,
        style: BASISKARTE,
        transformRequest: Offline.karteUmleiten()
      });
      karte.addControl(new maplibregl.NavigationControl({ showCompass: false }));
      // Wer die Karte selbst bewegt, will dort bleiben
      for (const n of ['dragstart', 'zoomstart'])
        karte.on(n, e => {
          if (e.originalEvent) folgen = false;
        });
      // Von weitem lägen die Punkte sonst alle aufeinander
      const weite = () => $('karte').classList.toggle('fern', karte.getZoom() < 13.5);
      karte.on('zoom', weite);
      weite();
      karte.touchZoomRotate.disableRotation();
      karte.on('click', formAntippen);
      karte.on('mousemove', e => {
        karte.getCanvas().style.cursor = getroffen(e).length ? 'pointer' : '';
      });
      karte.on('moveend', () => {
        if (breit && !$('liste').hidden) listeMalen(treffer());
      });
      // Fällt die Basiskarte aus, zeigt die Seite die Landeskarte
      let da = false;
      karte.on('error', e => {
        console.warn(e.error);
        if (!da && !karte.isStyleLoaded()) {
          da = true;
          karte.setStyle(LANDESKARTE);
        }
      });
      // Auch nach einem Wechsel auf die Landeskarte
      karte.on('style.load', () => {
        karte.addSource('formen', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        karte.addLayer({
          id: 'formen-f',
          type: 'fill',
          source: 'formen',
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': ['get', 'farbe'], 'fill-opacity': 0.35 }
        });
        karte.addLayer({
          id: 'formen-l',
          type: 'line',
          source: 'formen',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': ['get', 'farbe'], 'line-width': 5, 'line-opacity': 0.7 }
        });
        formenMalen(treffer());
        karte.addSource('sperren', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        karte.addLayer({
          id: 'sperren-f',
          type: 'fill',
          source: 'sperren',
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': ['get', 'farbe'], 'fill-opacity': 0.45 }
        });
        karte.addLayer({
          id: 'sperren-l',
          type: 'line',
          source: 'sperren',
          paint: { 'line-color': ['get', 'farbe'], 'line-width': 5 }
        });
        sperrenMalen();
      });
      karte.on('load', () => {
        da = true;
        karte.on('moveend', avBald);
        avBald();
      });
    }
    karte.resize();
    sperrenMalen();
    formenMalen(da);
    for (const m of lagen) m.remove();
    lagen = da.map(([x, i]) => {
      const m = new maplibregl.Marker({ element: marke(x) })
        .setLngLat(x.pos)
        .setPopup(
          new maplibregl.Popup({ offset: 14 }).setDOMContent(
            el(
              'div',
              {},
              el('b', {}, titelVon(x)),
              mitAdresse(x) ? el('div', {}, x.name) : x.adresse && el('div', {}, x.adresse),
              oeffnenKnopf(i),
              Blatt.symbolknopf('a', 'Route', {
                className: 'knopf symbol route',
                href: routeNach(x.pos),
                target: '_blank',
                rel: 'noopener noreferrer'
              })
            )
          )
        )
        .addTo(karte);
      m.plan = i;
      return m;
    });
    hervorheben();
    // Wer von einem Plan zurückkommt, findet denselben Ausschnitt wieder
    const wahl = JSON.stringify([art, $('suche').value]);
    ichMalen();
    if (hier) {
      if (folgen || wahl !== gezeigt) hierhin();
    } else if (da.length && wahl !== gezeigt) alleZeigen(da);
    gezeigt = wahl;
  }
  /* ---------- PDF direkt auf der Seite ----------
     Jede Seite wird erst gezeichnet, wenn sie beim Scrollen in die Nähe kommt, und dann als Bild gezeigt. So bleibt auch ein langes Dossier auf dem Handy flüssig. */
  let pdfjs = null,
    offen = [];
  const basis = new URL('pdf/', location.href).href,
    pdfLaden = () =>
      (pdfjs ??= import(basis + 'pdf.js?v=' + FASSUNG)
        .then(m => {
          m.GlobalWorkerOptions.workerSrc = basis + 'pdf.worker.js?v=' + FASSUNG;
          return m;
        })
        .catch(e => {
          pdfjs = null;
          throw e;
        }));
  const nahe = (e, f) => {
    const b = new IntersectionObserver(
      l => {
        if (l.some(x => x.isIntersecting)) {
          b.disconnect();
          f();
        }
      },
      { rootMargin: '600px 0px' }
    );
    b.observe(e);
    offen.push(() => b.disconnect());
  };
  // Zuletzt geöffnete Datei, damit mehrere Dokumente aus demselben Dossier nur einmal geladen werden
  let letzte = {};
  const pdfDaten = (datei, melden) => {
    if (letzte.datei !== datei) {
      const abbruch = new AbortController(),
        l = (letzte = { datei, abbruch, hoerer: new Set() });
      l.daten = auf(datei, key, {
        signal: abbruch.signal,
        melden(ist, ganz) {
          for (const f of l.hoerer) f(ist, ganz);
        }
      });
      l.daten.catch(() => {
        if (letzte === l) letzte = {};
      });
    }
    letzte.hoerer.add(melden);
    return letzte.daten;
  };
  /* Sucht ein Dokument im Dossier. Das Deckblatt verlinkt jede Zeile seines Inhalts mit der ersten Seite des Dokuments.
     Verglichen wird der gedruckte Titel. Ist er anders geschrieben, zählt die Reihenfolge, aber nur bei gleicher Anzahl. */
  async function imDossier(pdf, inhalt, d) {
    const deck = await pdf.getPage(1),
      worte = (await deck.getTextContent()).items,
      glatt = t => t.replace(/\s/g, '').toLowerCase(),
      titel = x => glatt(x.titel + (x.zusatz || '')),
      zeilen = [];
    for (const a of await deck.getAnnotations()) {
      if (a.subtype !== 'Link' || !Array.isArray(a.dest)) continue;
      const seite = (await pdf.getPageIndex(a.dest[0])) + 1,
        text = glatt(
          worte
            .filter(w => w.transform[5] > a.rect[1] && w.transform[5] < a.rect[3])
            .sort((x, y) => x.transform[4] - y.transform[4])
            .map(w => w.str)
            .join('')
        );
      zeilen.push({ seite, text: text.endsWith(seite) ? text.slice(0, -String(seite).length) : text });
    }
    zeilen.sort((a, b) => a.seite - b.seite);
    const passt = (z, t) => (z.includes('…') ? t.startsWith(z.split('…')[0]) : z === t),
      gesucht = titel(inhalt[d]),
      gleiche = zeilen.filter(z => passt(z.text, gesucht)),
      z =
        gleiche[inhalt.slice(0, d).filter(x => titel(x) === gesucht).length] ||
        (zeilen.length === inhalt.length + 1 ? zeilen[d + 1] : null);
    if (!z) return null;
    return { von: z.seite, bis: (zeilen[zeilen.indexOf(z) + 1]?.seite || pdf.numPages + 1) - 1 };
  }
  /* ---------- Wo stehe ich auf der Waldbrandkarte? ----------
     Zeigt das BORS-Feld gross zum Durchgeben am Funk, darunter den Ausschnitt rund um den Standort aus demselben PDF.
     Alles wird auf dem Gerät gerechnet und geht darum auch ohne Empfang. */
  const ORTWEIT = 200; // Meter vom Standort bis zum linken und rechten Rand des Ausschnitts
  function ortTeil(raster) {
    const m = raster === 20 ? 20 : 100,
      text = el('p', { role: 'status' }),
      feld = el('strong', {}),
      neben = el('p', {}),
      stand = el('small', {}),
      flaeche = el('i', { className: 'ortfeld' }),
      kreis = el('i', { className: 'ortkreis' }),
      punkt = el('i', { className: 'ich' }),
      ausschnitt = el('div', { className: 'ortkarte', hidden: true }, flaeche, kreis, punkt),
      aufKarte = el('i', { className: 'ich' }),
      e = el(
        'section',
        { className: 'ort', hidden: true, ariaLabel: 'Mein Standort' },
        el('div', {}, el('span', {}, 'Planquadrat'), feld, neben, text, stand),
        ausschnitt
      ),
      knopf = Blatt.wortknopf(
        'button',
        'Standort',
        {
          type: 'button',
          className: 'knopf wort orten',
          ariaPressed: 'false',
          ariaLabel: 'Mein Standort und Planquadrat'
        },
        'Mein Standort'
      );
    let warte = null,
      takt = 0,
      lage = null,
      seite = null,
      stelle = null, // { pos, genau, zeit }
      um = null, // Mitte des gezeichneten Ausschnitts in LV95
      breit = 0, // und seine Breite auf dem Bildschirm
      malt = false,
      ohne = false;
    const prozent = (i, x, y) => {
        i.style.left = x * 100 + '%';
        i.style.top = y * 100 + '%';
      },
      // Bei einem gedrehten oder fremden Blatt gäbe es keine Lage, dann bleibt es beim Namen des Felds
      anteil = p => {
        const [a, b] = Planquadrat.aufSeite(lage, p),
          v = seite.getViewport({ scale: 1 });
        return [a / v.width, 1 - b / v.height];
      };
    // Zeichnet neu, sobald man sich der Hälfte des Rands nähert
    async function ausschnittMalen(p) {
      if (
        malt ||
        (um &&
          Math.abs(ausschnitt.clientWidth - breit) < breit / 5 &&
          Math.max(Math.abs(um[0] - p[0]), Math.abs(um[1] - p[1])) < ORTWEIT / 3)
      )
        return;
      malt = true;
      try {
        const breite = ausschnitt.clientWidth * Math.min(3, devicePixelRatio || 1),
          scale = (breite * lage.mpp) / (2 * ORTWEIT),
          [a, b] = Planquadrat.aufSeite(lage, p),
          hoch = seite.getViewport({ scale: 1 }).height,
          c = el('canvas', { width: Math.round(breite), height: Math.round((breite * 3) / 4) });
        await seite.render({
          canvas: c,
          viewport: seite.getViewport({
            scale,
            offsetX: c.width / 2 - a * scale,
            offsetY: c.height / 2 - (hoch - b) * scale
          }),
          intent: 'print'
        }).promise;
        ausschnitt.querySelector('canvas')?.remove();
        ausschnitt.prepend(c);
        um = p;
        breit = ausschnitt.clientWidth;
      } catch (f) {
        console.warn(f);
        um = null;
      } finally {
        malt = false;
      }
      if (warte !== null) malen();
    }
    function malen() {
      const da = !!(stelle && lage);
      feld.hidden = feld.previousSibling.hidden = neben.hidden = !da;
      text.hidden = false;
      stand.textContent = '';
      if (!da) {
        ausschnitt.hidden = true;
        aufKarte.remove();
        text.textContent = ohne
          ? 'In diesem PDF fehlt die Lage der Karte. Bitte die Karte in Plan118 neu veröffentlichen.'
          : stelle
            ? 'Die Karte wird noch geladen …'
            : 'Standort wird gesucht …';
        return;
      }
      const o = Planquadrat.standort(lage, stelle.pos, stelle.genau, m);
      feld.textContent = o.name || 'Kein Feld';
      neben.textContent = o.nachbarn.length
        ? `Nahe am Rand. Vielleicht auch ${o.nachbarn.slice(0, 3).join(' oder ')}.`
        : stelle.genau > m / 2
          ? 'Der Standort ist ungenau. Das Nachbarfeld kann auch stimmen.'
          : '';
      neben.hidden = !neben.textContent;
      text.textContent =
        `Standort auf ${distanz(Math.ceil(stelle.genau / 5) * 5)} genau.` +
        (o.weg
          ? ` Du stehst ausserhalb dieser Karte, sie liegt ${distanz(o.weg.weit)} ${o.weg.richtung} von hier.`
          : '') +
        (raster === 0 ? ' Auf dieser Karte ist kein Raster gedruckt.' : '');
      if (Date.now() - stelle.zeit > 30000)
        stand.textContent = `Zuletzt bestimmt um ${new Date(stelle.zeit).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })} Uhr`;
      ausschnitt.hidden = !!o.weg;
      if (o.weg) {
        aufKarte.remove();
        return;
      }
      prozent(aufKarte, ...anteil(o.p));
      aufKarte.ziel?.append(aufKarte);
      ausschnittMalen(o.p);
      for (const i of [flaeche, kreis, punkt]) i.hidden = !um;
      if (!um) return;
      const x = q => (q - um[0]) / (2 * ORTWEIT) + 0.5,
        y = q => 0.5 - (q - um[1]) / (1.5 * ORTWEIT);
      prozent(punkt, x(o.p[0]), y(o.p[1]));
      prozent(kreis, x(o.p[0]), y(o.p[1]));
      kreis.style.width = (stelle.genau / ORTWEIT) * 100 + '%';
      prozent(flaeche, x(o.feld[0]), y(o.feld[1] + m));
      flaeche.style.width = (m / (2 * ORTWEIT)) * 100 + '%';
    }
    function aus() {
      if (warte !== null) navigator.geolocation.clearWatch(warte);
      clearInterval(takt);
      warte = stelle = um = null;
      knopf.ariaPressed = 'false';
      aufKarte.remove();
    }
    function an() {
      e.hidden = false;
      knopf.ariaPressed = 'true';
      malen();
      takt = setInterval(malen, 5000);
      warte = navigator.geolocation.watchPosition(
        ({ coords: c }) => {
          stelle = { pos: [c.longitude, c.latitude], genau: c.accuracy, zeit: Date.now() };
          malen();
        },
        f => {
          if (stelle && f.code !== f.PERMISSION_DENIED) return;
          aus();
          malen();
          text.textContent = ortFehler(f);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
      );
    }
    knopf.onclick = () => {
      if (warte === null) return an();
      aus();
      e.hidden = true;
    };
    offen.push(aus);
    return {
      e,
      knopf,
      bereit(daten, s) {
        seite = s;
        lage = Planquadrat.kartenlage(daten);
        ohne = !lage;
        if (warte !== null) malen();
      },
      seite(platz) {
        aufKarte.ziel = platz;
        if (warte !== null) malen();
      },
      // Auch auf der vergrösserten Seite soll der Punkt zu sehen sein
      async mitPunkt(bild) {
        if (!aufKarte.isConnected) return null;
        const c = el('canvas', { width: bild.naturalWidth, height: bild.naturalHeight }),
          s = c.getContext('2d'),
          r = c.width / 130;
        s.drawImage(bild, 0, 0);
        s.beginPath();
        s.arc(
          (parseFloat(aufKarte.style.left) / 100) * c.width,
          (parseFloat(aufKarte.style.top) / 100) * c.height,
          r,
          0,
          7
        );
        s.fillStyle = '#1a73e8';
        s.strokeStyle = '#fff';
        s.lineWidth = r / 2;
        s.fill();
        s.stroke();
        const src = URL.createObjectURL(await new Promise(f => c.toBlob(f, 'image/jpeg', 0.88)));
        offen.push(() => URL.revokeObjectURL(src));
        return src;
      }
    };
  }
  function pdfTeil(p, n, x, stelle) {
    const dok = x?.inhalt?.[stelle],
      name = dok ? [dok.titel, dok.zusatz].filter(Boolean).join(': ') : p.name;
    let ab = 1;
    const status = el('p', { role: 'status', hidden: true }),
      ort = p.art === 'wald' && navigator.geolocation ? ortTeil(x?.raster) : null,
      nochmals = () => {
        letzte.abbruch?.abort();
        letzte = {};
        weg();
      },
      laedt = ladebild('Dokument wird geladen', nochmals),
      seiten = el('div', { className: 'seiten' }),
      knopf = Blatt.symbolknopf(
        'button',
        dok ? 'Ganzes Dossier als PDF' : `Als PDF (${p.mb} MB)`,
        { type: 'button' },
        'PDF'
      ),
      teil = el(
        'section',
        { className: 'pdf' },
        el('div', { className: 'pdfkopf' + (ort ? ' mitort' : '') }, el('h2', {}, name), ort?.knopf, knopf),
        ort?.e,
        status,
        laedt.e,
        seiten
      );
    /* Am Computer passt jede Seite auf den Bildschirm. Zwei hochformatige stehen nebeneinander, wenn sie dafür kaum kleiner werden. */
    const paare = () => {
        const hoch = seiten.querySelectorAll('.hoch');
        if (!hoch.length) return;
        const ganz = (innerHeight - $('oben').offsetHeight - 90) * hoch[0].style.getPropertyValue('--form');
        seiten.classList.toggle('paare', hoch.length > 1 && (seiten.clientWidth - 16) / 2 > ganz * 0.7);
      },
      waechter = new ResizeObserver(paare);
    waechter.observe(seiten);
    offen.push(() => waechter.disconnect());
    const holen = () => pdfDaten(p.datei, laedt.melden);
    let da = false;
    offen.push(laedt.weg);
    knopf.onclick = async () => {
      knopf.disabled = true;
      try {
        const src = URL.createObjectURL(new Blob([await holen()], { type: 'application/pdf' })),
          a = Blatt.symbolknopf(
            'a',
            'PDF öffnen',
            { href: src + (ab > 1 ? '#page=' + ab : ''), target: '_blank', rel: 'noopener' },
            'PDF'
          );
        offen.push(() => URL.revokeObjectURL(src));
        knopf.replaceWith(a);
        a.click();
      } catch (f) {
        knopf.disabled = false;
        status.hidden = false;
        status.textContent = f.message;
      }
    };
    const zeichnen = async () => {
      try {
        const [m, d] = await Promise.all([pdfLaden(), holen()]);
        if (n !== nr) return;
        da = true;
        const lauf = m.getDocument({
          data: new Uint8Array(d.slice(0)),
          standardFontDataUrl: basis,
          wasmUrl: basis,
          isEvalSupported: false,
          enableXfa: false
        });
        offen.push(() => lauf.destroy());
        const pdf = await lauf.promise;
        if (n !== nr) return;
        ort?.bereit(d, await pdf.getPage(1));
        const teil = dok ? await imDossier(pdf, x.inhalt, stelle) : null;
        if (n !== nr) return;
        ab = teil?.von || 1;
        laedt.weg();
        status.hidden = !dok || !!teil;
        status.textContent = 'Dieses Dokument liess sich im Dossier nicht finden. Hier steht das ganze Dossier.';
        for (let i = ab; i <= (teil?.bis || pdf.numPages); i++) {
          const s = await pdf.getPage(i);
          if (n !== nr) return;
          const g = s.getViewport({ scale: 1 }),
            platz = el('button', {
              type: 'button',
              className: 'seite',
              ariaLabel: `${name}, Seite ${teil ? i - ab + 1 : i} vergrössern`
            });
          platz.style.aspectRatio = `${g.width}/${g.height}`;
          platz.style.setProperty('--form', g.width / g.height);
          platz.classList.toggle('hoch', g.width < g.height);
          seiten.append(platz);
          paare();
          nahe(platz, async () => {
            try {
              const v = s.getViewport({ scale: Math.min(3, 2400 / Math.max(g.width, g.height)) }),
                c = el('canvas', { width: Math.round(v.width), height: Math.round(v.height) });
              await s.render({ canvas: c, viewport: v, intent: 'print' }).promise;
              const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
              c.width = 0;
              s.cleanup();
              if (n !== nr) return;
              const src = URL.createObjectURL(b);
              offen.push(() => URL.revokeObjectURL(src));
              const bild = el('img', { src, alt: '' });
              platz.append(bild);
              if (i === 1) ort?.seite(platz);
              platz.onclick = async () =>
                Blatt.gross((i === 1 && (await ort?.mitPunkt(bild))) || src, `${name}, Seite ${teil ? i - ab + 1 : i}`);
            } catch (f) {
              if (n === nr) platz.textContent = 'Diese Seite lässt sich nicht anzeigen: ' + f.message;
            }
          });
        }
      } catch (f) {
        if (n !== nr) return;
        if (!da) laedt.fehler(f.message);
        else {
          laedt.weg();
          status.hidden = false;
          status.textContent = `Die Anzeige geht nicht (${f.message}). Bitte «Als PDF» benutzen.`;
        }
      }
    };
    nahe(teil, zeichnen);
    return teil;
  }
  const aufraeumen = () => {
    for (const f of offen) f();
    offen = [];
  };
  let nr = 0;
  const gescrollt = {},
    zurueck = ziel =>
      Blatt.wortknopf('button', 'Zurück', {
        type: 'button',
        className: 'knopf wort zurueck',
        onclick() {
          location.hash = ziel;
        }
      }),
    // Adresse eines Dokuments: Plan, PDF und darin die Stelle im Inhalt
    dokWeg = (i, p, d) => `#${adr(i)}/${p}${d == null ? '' : '.' + d}`;
  // Ohne das Zeichen «Objekt» auf der Karte führt die Route zur Adresse
  const routeNach = ([lon, lat]) =>
      `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lon.toFixed(6)}`,
    mitRoute = (b, x) => (!b.weg && mitAdresse(x) && x.pos ? { ...b, weg: routeNach(x.pos) } : b);
  function dokumente(x, i, zeilen) {
    const l = [],
      ds = x.pdf.findIndex(p => p.art === 'dossier');
    if (ds >= 0) l.push({ t: 'Dossier', u: 'Alles in einem PDF', href: dokWeg(i, ds) });
    x.pdf.forEach((p, k) => {
      // Das Dossier enthält den Einsatzplan schon
      if (k !== ds && !(p.art === 'plan' && ds >= 0)) l.push({ t: p.name, href: dokWeg(i, k) });
    });
    // Den Feuerwehrplan gibt es als eigenes PDF, darum nicht nochmals als Teil des Dossiers
    const fp = x.pdf.some(p => p.art === 'fplan');
    (x.inhalt || []).forEach((d, k) => {
      if (!(fp && d.fplan)) l.push({ t: d.titel, u: d.zusatz, href: dokWeg(i, ds, k) });
    });
    for (const t of x.notizen || zeilen) if (!(fp && /^Feuerwehrplan: Detailpl(ä|ae)ne$/.test(t))) l.push({ t });
    return l;
  }
  // «Wichtige Dokumente» steht auf dem Blatt als Text. Hier wird daraus die Liste zum Antippen.
  function mitDokumenten(b, x, i) {
    const teile = [...b.teile],
      k = teile.findIndex(t => t.a === 'titel' && t.t === 'Wichtige Dokumente'),
      alt = k < 0 ? [] : teile.splice(k, 2)[1].l.map(z => z.t),
      l = dokumente(x, i, alt);
    if (l.length)
      teile.splice(
        k < 0 ? teile.length : k,
        0,
        { a: 'titel', t: 'Wichtige Dokumente', ...(teile.some(t => t.kapitel) ? { kapitel: 1 } : {}) },
        { a: 'dokumente', l }
      );
    return { ...b, teile };
  }
  let listenstelle = null; // wo die Liste stand, bevor ein Plan aufging
  function einzelnZeigen(x, ...k) {
    if ($('einzeln').hidden) listenstelle = scrollY;
    kopf(x);
    $('liste').hidden = $('karte').hidden = true;
    $('einzeln').hidden = false;
    $('einzeln').replaceChildren(...k);
    scrollTo(0, 0);
  }
  function dokument(i, k, d) {
    const x = V.l[i],
      p = x?.pdf[k];
    if (!p) {
      location.hash = x ? adr(i) : '';
      return;
    }
    // Am Computer stehen die anderen Dokumente daneben, zum Wechseln mit einem Klick
    const hier = dokWeg(i, k, d),
      andere = dokumente(x, i, []).filter(z => z.href);
    einzelnZeigen(
      x,
      el(
        'div',
        { className: 'dokseite' },
        el(
          'aside',
          { className: 'leiste' },
          zurueck(adr(i)),
          el(
            'div',
            {},
            el('b', {}, titelVon(x)),
            el('span', {}, [x.nr, mitAdresse(x) ? x.name : x.adresse].filter(Boolean).join(' · '))
          ),
          x.hinweis ? el('p', {}, x.hinweis) : null,
          andere.length > 1
            ? el(
                'nav',
                { ariaLabel: 'Dokumente' },
                andere.map(z =>
                  el(
                    'a',
                    { href: z.href, ...(z.href === hier ? { ariaCurrent: 'page' } : {}) },
                    el('b', {}, z.t),
                    z.u ? el('small', {}, z.u) : null
                  )
                )
              )
            : null
        ),
        pdfTeil(p, nr, x, d)
      )
    );
  }
  // Link auf diesen Plan, zum Weiterleiten oder als QR-Code zum Abfotografieren
  function teilen(i) {
    const x = V.l[i],
      url = `${location.origin}${location.pathname}#${adr(i)}`,
      titel = [x.nr, x.name].filter(Boolean).join(' '),
      q = qrcode(0, 'M'),
      stand = el('p', { role: 'status' }),
      d = el('dialog', { id: 'teilen' });
    q.addData(url);
    q.make();
    const kopieren = async () => {
      try {
        await navigator.clipboard.writeText(url);
        stand.textContent = 'Der Link ist kopiert.';
      } catch {
        stand.textContent = 'Kopieren geht hier nicht. Bitte den Link oben markieren.';
      }
    };
    d.append(
      el(
        'div',
        { className: 'appkopf' },
        el('h2', {}, titel),
        el('button', { type: 'button', onclick: () => d.close() }, 'Schliessen')
      ),
      el('img', { src: q.createDataURL(8, 32), alt: 'QR-Code mit dem Link zu diesem Plan' }),
      el('p', { className: 'adresse' }, url),
      ...(navigator.share
        ? [
            el(
              'button',
              {
                type: 'button',
                className: 'knopf',
                // Wer das Teilen selbst abbricht, braucht keine Meldung
                onclick: () => navigator.share({ title: titel, url }).catch(e => e.name !== 'AbortError' && kopieren())
              },
              'Link weiterleiten'
            )
          ]
        : []),
      el('button', { type: 'button', className: navigator.share ? '' : 'knopf', onclick: kopieren }, 'Link kopieren'),
      stand,
      el('p', { className: 'leise' }, 'Zum Öffnen braucht es das Kennwort dieser Seite.')
    );
    d.onclose = () => d.remove();
    document.body.append(d);
    d.showModal();
    offen.push(() => d.close()); // auch «Zurück» am Handy schliesst das Fenster
  }
  const mitTeilen = (blatt, i) => {
    blatt
      .querySelector('header')
      .append(Blatt.wortknopf('button', 'Teilen', { type: 'button', onclick: () => teilen(i) }));
    return blatt;
  };
  /* Abgehaktes bleibt beim Wechsel in ein Dokument und beim Neuladen, auf diesem Gerät und in diesem Fenster. Nach zwölf Stunden
     oder mit einer neuen Fassung beginnt die Liste leer, damit beim nächsten Einsatz nichts schon erledigt aussieht. */
  const HAKEN_STUNDEN = 12;
  function haken(seite, x) {
    const l = [...seite.querySelectorAll('.haken input')],
      name = `${SCHLUESSEL}-haken-${x.blatt}`;
    if (!l.length) return;
    try {
      const alt = JSON.parse(sessionStorage.getItem(name) || 'null');
      if (alt && Date.now() - alt.zeit < HAKEN_STUNDEN * 36e5) for (const k of alt.l) if (l[k]) l[k].checked = true;
    } catch {
      /* privater Modus */
    }
    const text = el('span'),
      stand = el(
        'div',
        { className: 'erledigt', role: 'status' },
        text,
        el(
          'button',
          {
            type: 'button',
            onclick() {
              for (const k of l) k.checked = false;
              merken();
            }
          },
          'Zurücksetzen'
        )
      ),
      // Die Zeile steht immer da, sonst spränge die Seite beim ersten Haken
      zaehlen = () => {
        const n = l.filter(k => k.checked).length;
        text.textContent = `${n} von ${l.length} erledigt`;
        stand.lastElementChild.style.visibility = n ? '' : 'hidden';
      },
      merken = () => {
        zaehlen();
        try {
          sessionStorage.setItem(
            name,
            JSON.stringify({ zeit: Date.now(), l: l.flatMap((k, i) => (k.checked ? [i] : [])) })
          );
        } catch {
          /* privater Modus */
        }
      };
    for (const k of l) k.addEventListener('change', merken);
    zaehlen();
    seite.querySelector('header').after(stand);
  }
  async function einzeln(i) {
    const x = V.l[i],
      n = nr;
    if (!x) {
      location.hash = '';
      return;
    }
    // Der Titel ist schon bekannt und steht gleich da. Ohne Text folgt direkt das PDF, sonst wird das Blatt geladen.
    const laedt = x.blatt && ladebild('Plan wird geladen', weg),
      blatt = el(
        'div',
        {},
        mitTeilen(
          Blatt.zeigen({
            nr: x.nr,
            ...anrede(x),
            stand: '',
            teile: []
          }),
          i
        ),
        laedt ? laedt.e : x.pdf.map(p => pdfTeil(p, n, x))
      );
    const hinweise = el('div', { className: 'hinweise' }, ...(x.bis ? [] : achtung(x)));
    if (!x.bis) hinweise.dataset.hinweise = x.nr;
    einzelnZeigen(
      x,
      hinweise,
      ...(x.hinweis ? [el('div', { className: 'leiste' }, el('p', {}, x.hinweis))] : []),
      blatt
    );
    if (!laedt) return;
    const abbruch = new AbortController();
    offen.push(() => abbruch.abort(), laedt.weg);
    try {
      const b = await json(x.blatt, { melden: laedt.melden, signal: abbruch.signal });
      if (n !== nr) return;
      const seite = mitTeilen(
        Blatt.zeigen(mitDokumenten(mitRoute({ ...b, ...(mitAdresse(x) ? anrede(x) : {}) }, x), x, i)),
        i
      );
      seite.addEventListener('click', e => {
        if (e.target.closest('.dokumente a, .fuehrt a')) gescrollt[i] = scrollY;
      });
      haken(seite, x);
      laedt.weg();
      blatt.replaceChildren(seite);
      // Wer aus einem Dokument zurückkommt, steht wieder an derselben Stelle
      if (gescrollt[i]) scrollTo(0, gescrollt[i]);
      delete gescrollt[i];
    } catch (e) {
      if (n === nr) laedt.fehler(e.message);
    }
  }
  function weg() {
    if (!V) return;
    nr++;
    aufraeumen();
    const h = location.hash.slice(1);
    const m = h.match(/^([^/]+)(?:\/(\d+)(?:\.(\d+))?)?$/),
      i = m ? V.l.findIndex((_, i) => adr(i) === m[1]) : -1;
    if (!m) {
      malen();
      if (listenstelle !== null) scrollTo(0, listenstelle);
      listenstelle = null;
    } else if (m[2]) dokument(i, +m[2], m[3] && +m[3]);
    else einzeln(i);
  }
  addEventListener('hashchange', weg);
  $('suche').oninput = () => {
    if (location.hash) location.hash = '';
    else malen();
  };
  for (const b of $('ansicht').children)
    b.onclick = () => {
      ansicht = b.dataset.a;
      if (ansicht === 'liste' && wache !== null) return nahAus(); // zurück zu allen Plänen
      if (location.hash) location.hash = '';
      else malen();
    };

  /* ---------- App und offline ---------- */
  const FRAGEN_AB = 50e6, // so viel lädt die App ohne zu fragen
    mb = b => (b < 1e6 ? 'weniger als 1 MB' : `${Math.round(b / 1e6)} MB`);
  let einbau = null, // Angebot des Browsers, die Seite zu installieren
    lauf = null, // laufender Download
    anteil = 0,
    offenNeu = 0, // Grösse einer Aktualisierung, die auf ein Ja wartet
    meldung = '',
    geprueft = Date.now();
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    einbau = e;
    einladen();
    if ($('app').open) appMalen();
  });
  addEventListener('appinstalled', () => {
    einbau = null;
    einladen();
    if ($('app').open) appMalen();
  });
  const alsApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    apple = () =>
      /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  /* Einladung gleich nach dem Anmelden. Sie erscheint nur, wo Installieren wirklich geht, und nach «Später» einen Monat lang nicht mehr. */
  const SPAETER = SCHLUESSEL + '-spaeter';
  function einladen() {
    let bis = 0;
    try {
      bis = +localStorage.getItem(SPAETER) || 0;
    } catch {
      /* privater Modus */
    }
    $('rein').hidden = !V || lokal || alsApp() || Date.now() < bis || !(einbau || apple());
    $('rein-ja').hidden = !einbau;
    $('rein-text').textContent = einbau
      ? 'Eigenes Symbol, ohne Browserleiste, auf Wunsch auch ohne Internet.'
      : 'In Safari auf «Teilen» tippen, dann «Zum Home-Bildschirm».';
    hoehe();
  }
  async function installieren() {
    const e = einbau;
    einbau = null; // der Browser erlaubt die Frage nur einmal
    await e?.prompt();
    einladen();
  }
  $('rein-ja').onclick = installieren;
  $('rein-nein').onclick = () => {
    try {
      localStorage.setItem(SPAETER, Date.now() + 30 * 864e5);
    } catch {
      /* privater Modus */
    }
    $('rein').hidden = true;
    hoehe();
  };
  function appKnopf() {
    const k = $('app-auf');
    k.hidden = !Offline.geht;
    const da = !!Offline.stand(),
      text = lauf ? `${Math.floor(anteil * 100)} %` : offenNeu ? 'Neu' : '';
    k.classList.toggle('da', da && !text);
    k.lastElementChild.textContent = text;
    k.querySelector('b').textContent = lauf
      ? 'Wird geladen'
      : offenNeu
        ? 'Neue Daten laden'
        : da
          ? 'Offline bereit'
          : 'Offline einrichten';
    $('mehr').classList.toggle('neu', !!text);
    hoehe();
  }
  async function offlineLaden(umfang) {
    if (lauf) return;
    lauf = new AbortController();
    anteil = 0;
    meldung = '';
    appKnopf();
    if ($('app').open) appMalen();
    try {
      await Offline.laden({
        paket: P,
        V,
        umfang,
        karte: BASISKARTE,
        signal: lauf.signal,
        melden(fertig, gross) {
          anteil = gross ? Math.min(1, fertig / gross) : 0;
          appKnopf();
          const b = document.querySelector('#app progress');
          if (b) b.value = anteil;
        }
      });
      offenNeu = 0;
    } catch (e) {
      meldung = lauf.signal.aborted ? 'Angehalten. Beim nächsten Mal fehlt nur noch der Rest.' : e.message;
    }
    lauf = null;
    appKnopf();
    if ($('app').open) appMalen();
  }
  // Hält die Daten auf dem Gerät aktuell. Kleines lädt von selbst, Grosses erst auf Knopfdruck.
  async function pflegen() {
    const s = Offline.stand();
    if (!s || lokal || lauf || s.paket.verzeichnis === P.verzeichnis) return;
    const { gross } = await Offline.fehlend(P, V, s.umfang);
    if (gross <= FRAGEN_AB) return offlineLaden(s.umfang);
    offenNeu = gross;
    appKnopf();
  }
  async function appMalen() {
    const s = Offline.stand(),
      knopf = (t, onclick, mehr = {}) => el('button', { type: 'button', onclick, ...mehr }, t);
    // Zuerst rechnen, dann malen: sonst springt das Fenster
    const alles = lokal ? 0 : (await Offline.fehlend(P, V, 'alles')).gross,
      ohne = lokal ? 0 : (await Offline.fehlend(P, V, 'ohne')).gross;
    $('app-rein').replaceChildren(
      ...(alsApp()
        ? [el('p', {}, 'Plan118 ist auf diesem Gerät installiert.')]
        : einbau
          ? [
              el('p', {}, 'Plan118 bekommt ein eigenes Symbol und öffnet sich ohne Browserleiste.'),
              knopf(
                'Installieren',
                async () => {
                  await installieren();
                  appMalen();
                },
                { className: 'knopf' }
              )
            ]
          : [
              el(
                'p',
                {},
                apple()
                  ? 'Installieren: in Safari auf «Teilen» tippen und «Zum Home-Bildschirm» wählen. Danach Plan118 dort öffnen und die Daten in der App laden.'
                  : 'Installieren: im Menü des Browsers «App installieren» oder «Zum Startbildschirm hinzufügen» wählen.'
              )
            ])
    );
    const aktuell = s?.paket.verzeichnis === P.verzeichnis,
      hatPdf = V.l.some(x => x.pdf.length);
    $('app-daten').replaceChildren(
      el('h3', {}, 'Ohne Internet'),
      el(
        'p',
        { role: 'status' },
        lauf
          ? 'Die Daten werden geladen. Bitte die Seite offen lassen.'
          : s
            ? `Auf diesem Gerät: Stand ${s.stand}, ${s.umfang === 'alles' ? 'mit allen PDF' : 'ohne PDF'}. ${aktuell ? 'Das ist der neuste Stand.' : `Auf dem Server liegt ein neuer Stand (${mb(offenNeu)}).`}`
            : 'Lade die Pläne auf dieses Gerät, dann gehen sie auch ohne Empfang. Sie bleiben verschlüsselt.'
      ),
      ...(meldung ? [el('p', { className: 'fehler' }, meldung)] : []),
      ...(lauf
        ? [el('progress', { value: anteil }), knopf('Anhalten', () => lauf?.abort())]
        : lokal
          ? []
          : [
              ...(aktuell && s.umfang === 'alles'
                ? []
                : [
                    knopf(`${hatPdf ? 'Alles mit PDF' : 'Alles'} laden (${mb(alles)})`, () => offlineLaden('alles'), {
                      className: 'knopf'
                    })
                  ]),
              ...(aktuell || !hatPdf
                ? []
                : [knopf(`Nur Einsatzpläne ohne PDF (${mb(ohne)})`, () => offlineLaden('ohne'))])
            ]),
      ...(s && !lauf
        ? [
            knopf('Daten vom Gerät löschen', async () => {
              await Offline.loeschen();
              offenNeu = 0;
              appKnopf();
              appMalen();
            }),
            el('p', {}, 'Neue Pläne holt die App von selbst, sobald du sie mit Internet öffnest.')
          ]
        : [])
    );
  }
  // Das Menü schliesst nach der Wahl und bei einem Tipp daneben
  document.addEventListener('click', e => {
    if (!e.target.closest('#mehr summary')) $('mehr').open = false;
  });
  $('mehr').onkeydown = e => {
    if (e.key !== 'Escape') return;
    $('mehr').open = false;
    $('mehr').firstElementChild.focus();
  };
  $('app-auf').onclick = () => {
    $('app').showModal();
    appMalen();
  };
  $('app-zu').onclick = () => $('app').close();
  $('hilfe-auf').onclick = () => $('hilfe').showModal();
  $('hilfe-zu').onclick = () => $('hilfe').close();

  // Liegt ein neues Paket auf dem Server? In der Übersicht erscheint es gleich, in einem Plan erst auf Knopfdruck.
  async function neuerStand() {
    try {
      const war = lokal,
        p = await paket();
      if (p.verzeichnis !== P.verzeichnis) await oeffnen(key, p);
      else if (war !== lokal) zeigen();
    } catch (e) {
      if (e.name === 'OperationError')
        location.reload(); // neues Kennwort
      else console.warn(e);
    }
  }
  async function pruefen() {
    if (!V || document.hidden || Date.now() - geprueft < 60000) return;
    geprueft = Date.now();
    if (!location.hash.slice(1)) return neuerStand();
    const r = await fetch('paket.json', { cache: 'no-store' }).catch(() => null);
    if (!r?.ok || r.headers.get('x-plan118') === 'lokal') return;
    $('neu').hidden = (await r.json()).verzeichnis === P.verzeichnis;
    hoehe();
  }
  document.addEventListener('visibilitychange', pruefen);
  addEventListener('online', () => {
    geprueft = 0;
    pruefen();
  });
  $('neu').querySelector('button').onclick = neuerStand;

  (async () => {
    // Bis hier zeigt die Seite schon ohne Programm, dass sie lädt (Klasse «laedt» in seite.html)
    const bereit = () => $('tor').classList.remove('laedt');
    // Nie in einer fremden Seite nach dem Kennwort fragen. Die Vorgabe in der .htaccess kommt nicht bei jedem Hosting an.
    if (window.top !== window) {
      bereit();
      for (const e of $('tor').querySelectorAll('label, input, button')) e.remove();
      $('tor-text').replaceChildren(
        'Diese Seite ist in eine andere eingebettet. Bitte direkt öffnen: ',
        el('a', { href: location.origin + location.pathname, target: '_blank', rel: 'noopener' }, location.host)
      );
      return;
    }
    if (!globalThis.crypto?.subtle || !/^https?:$/.test(location.protocol)) {
      bereit();
      $('tor-text').textContent =
        location.protocol === 'file:'
          ? 'Diese Seite gehört auf einen Webserver. Bitte alle Dateien aus dem ZIP dorthin laden.'
          : 'Bitte die Seite mit https:// am Anfang öffnen. Ohne sichere Verbindung lassen sich die Pläne nicht entschlüsseln.';
      return;
    }
    $('tor').querySelector('button').disabled = false; // vorher ginge ein Klick ins Leere
    const gemerkt = await Anmeldung.lesen(),
      g = gemerkt?.k;
    if (!g) bereit();
    if (gemerkt?.abgelaufen)
      $('tor-text').textContent =
        `Seit ${TAGE} Tagen nicht benutzt, darum abgemeldet. Bitte das Kennwort neu eingeben.`;
    const laedt = g && ladebild('Pläne werden geladen', () => location.reload(), $('tor-laedt'));
    try {
      const p = await paket(); // auch ohne gemerkte Anmeldung, damit eine alte Seite gleich ersetzt wird
      if (!g) return;
      await oeffnen(g, p, laedt);
      Anmeldung.merken(g).catch(e => console.warn(e)); // ab heute wieder die volle Frist
      laedt.weg();
    } catch (e) {
      // Ohne Verbindung hilft kein Kennwort, nur ein neuer Versuch
      if (g && e.name !== 'OperationError') {
        laedt.fehler(e.message);
        return;
      }
      bereit();
      if (e.name === 'OperationError') await Anmeldung.vergessen();
      $('tor-text').textContent =
        e.name === 'OperationError' ? 'Das Kennwort wurde geändert. Bitte neu eingeben.' : e.message;
    }
  })();
})();
