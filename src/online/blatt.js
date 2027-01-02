/* Zeigt ein Blatt fürs Handy an. Läuft im Online-Paket, ohne weitere Dateien.
   Ein Blatt ist {titel, nr, unter, stand, weg, teile}. Aller Text kommt als Text auf die Seite, nie als HTML. */
/* exported Blatt */
/* global Blatt:off */
const Blatt = (() => {
  /* Verlangt ein Handy die «Desktopwebsite», tut der Browser, als wäre der Bildschirm rund 1000 Punkte breit, und alles wird winzig.
     Dann vergrössert sich die Seite selbst, bis sie wieder auf den Bildschirm passt. Es zählt immer die echte Breite. */
  function breite() {
    const w = innerWidth,
      s = [screen.width, screen.height].sort((a, b) => a - b),
      echt = w > innerHeight ? s[1] : s[0],
      klein = s[0] > 0 && s[0] < 700 && w > echt * 1.2,
      wurzel = document.documentElement,
      b = klein ? echt : w;
    wurzel.style.zoom = klein ? w / echt : '';
    wurzel.style.setProperty('--zoom', klein ? w / echt : 1);
    wurzel.classList.toggle('schmal', b <= 700);
    wurzel.classList.toggle('eng', b <= 480);
    wurzel.classList.toggle('klapp', b < 1100); // Kapitel zum Aufklappen
    return b;
  }
  breite();
  addEventListener('resize', breite);
  const el = (t, a = {}, ...k) => {
    const e = Object.assign(document.createElement(t), a);
    e.append(...k.flat(Infinity).filter(x => x != null && x !== false));
    return e;
  };
  const text = t =>
    (Array.isArray(t) ? t : [{ t }]).map(s => (s.b ? el('b', { className: s.c ? 'rot' : '' }, s.t) : s.t));
  const nummer = t => {
    const n = ((t || '').match(/\+?\d[\d\s'’./-]{5,}/) || [''])[0].replace(/[^\d+]/g, '');
    return n.length >= 9 ? n : /^1\d\d$/.test((t || '').trim()) ? t.trim() : '';
  };
  function gross(src, alt) {
    const d = el('dialog', { className: 'gross' }),
      b = el('img', { src, alt });
    let weit = false;
    const rahmen = el('div', {}, b);
    // Vergrössert wird dort, wo der Finger ist
    b.onclick = e => {
      const r = b.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height;
      weit = !weit;
      d.classList.toggle('weit', weit);
      if (!weit) return;
      rahmen.scrollTo(b.offsetWidth * x - rahmen.clientWidth / 2, b.offsetHeight * y - rahmen.clientHeight / 2);
    };
    d.append(el('button', { type: 'button', onclick: () => d.close() }, 'Schliessen'), rahmen);
    d.onclose = () => d.remove();
    document.body.append(d);
    d.showModal();
  }
  // Nur Symbole, der Name steht im Hinweis und für Vorleseprogramme
  const SYMBOL = {
    Kapitel: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
    Zurück: 'M19.500 12h-15M11 5.500 4.500 12l6.500 6.500',
    PDF: 'M13.500 3H6.500v18h11V7zM13.500 3v4h4M12 10.500v6.500m-2.500-2.500 2.500 2.500 2.500-2.500',
    Route: 'M20.500 3.500 3.500 10.800l7.200 2.500 2.500 7.200z',
    Standort:
      'M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4M12 6.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM12 11.900v.2',
    Teilen:
      'M8.300 10.700l7.400-4.300M8.300 13.300l7.400 4.300M5.500 9.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600M18.500 2.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600M18.500 16.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600'
  };
  function symbol(name) {
    const ns = 'http://www.w3.org/2000/svg',
      s = document.createElementNS(ns, 'svg'),
      p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', SYMBOL[name]);
    s.append(p);
    return s;
  }
  const symbolknopf = (tag, name, a, zeichen = name) =>
    el(tag, { className: 'knopf symbol', title: name, ariaLabel: name, ...a }, symbol(zeichen));
  // Mit Wort daneben, wo Platz ist
  const wortknopf = (tag, zeichen, a, wort = zeichen) =>
    el(tag, { className: 'knopf wort', ...a }, symbol(zeichen), el('span', {}, wort));
  const voll = t => (Array.isArray(t) ? t.some(s => s.t.trim()) : !!t?.trim());
  const ART = {
    titel: x => el('h2', { className: x.rot ? 'rot' : '' }, x.t),
    link: x =>
      el(
        'p',
        {},
        /^https?:/.test(x.href) ? el('a', { href: x.href, target: '_blank', rel: 'noopener noreferrer' }, x.t) : x.t
      ),
    absatz: x => el('p', {}, text(x.t)),
    zwischentitel: x => el('h3', {}, text(x.t)),
    liste: x =>
      el(
        x.nummern ? 'ol' : 'ul',
        { className: x.haken ? 'haken' : '', ...(x.nummern && x.ab ? { start: x.ab } : {}) },
        x.l.map(z =>
          el(
            'li',
            { className: z.unter ? 'unter' : '' },
            x.haken && !z.unter
              ? el('label', {}, el('input', { type: 'checkbox' }), el('span', {}, text(z.t)))
              : text(z.t)
          )
        )
      ),
    // Was es nicht gibt, steht ab zwei Angaben in einer Zeile. So fällt auf, was es gibt.
    werte: x => {
      const fehlt = x.l.filter(([, v, wichtig]) => !wichtig && /^(nein|keine?)$/i.test((v || '').trim())),
        kurz = fehlt.length > 1 ? fehlt : [];
      return [
        kurz.length < x.l.length
          ? el(
              'dl',
              {},
              x.l
                .filter(z => !kurz.includes(z))
                .map(([k, v, wichtig]) =>
                  el('div', { className: wichtig ? 'wichtig' : '' }, el('dt', {}, k), el('dd', {}, v))
                )
            )
          : null,
        kurz.length
          ? el('p', { className: 'fehlt' }, 'Nicht vorhanden: ', el('b', {}, kurz.map(z => z[0]).join(', ')))
          : null
      ];
    },
    // Zum Antippen, was ein Ziel hat, der Rest als Hinweis
    dokumente: x =>
      el(
        'ul',
        { className: 'dokumente' },
        x.l.map(({ t, u, href }, _, l) => {
          // Heissen mehrere gleich, steht gross, was sie unterscheidet
          const gleiche = u && l.filter(z => z.t === t).length > 1,
            innen = [el('b', {}, gleiche ? u : t), u ? el('small', {}, gleiche ? t : u) : null],
            e = href ? el('a', { href }, innen) : el('div', {}, innen);
          e.dataset.titel = t;
          return el('li', {}, e);
        })
      ),
    kontakte: x =>
      el(
        'div',
        { className: 'kontakte' },
        x.l.map(c => {
          const n = nummer(c.telefon),
            innen = [
              el('span', {}, el('b', {}, c.funktion || c.name), c.funktion && c.name ? el('small', {}, c.name) : null),
              el('strong', {}, c.telefon || '')
            ];
          return n ? el('a', { href: 'tel:' + n }, innen) : el('div', {}, innen);
        })
      ),
    bild: x =>
      el(
        'figure',
        {},
        el(
          'button',
          {
            type: 'button',
            className: 'bild',
            ariaLabel: 'Bild vergrössern',
            onclick: () => gross(x.src, x.alt || '')
          },
          el('img', {
            src: x.src,
            alt: x.alt || '',
            // Das Seitenverhältnis bestimmt am Computer, wie breit das Bild sein darf
            onload: e => e.target.style.setProperty('--form', e.target.naturalWidth / e.target.naturalHeight)
          })
        ),
        x.t ? el('figcaption', {}, text(x.t)) : null
      ),
    legende: x =>
      el(
        'ul',
        { className: 'legende' },
        x.l.map(z => el('li', {}, el('img', { src: z.src, alt: '' }), z.t))
      ),
    // Am Handy wird aus jeder Zeile einer grossen Tabelle eine Karte, sonst müsste man seitwärts schieben
    tabelle: x =>
      el(
        'div',
        {
          className:
            'tabelle' + (x.kopf.filter(Boolean).length > 3 && x.zeilen.some(z => z.l?.some(voll)) ? ' karten' : '')
        },
        el(
          'table',
          {},
          x.kopf.some(Boolean)
            ? el(
                'thead',
                {},
                el(
                  'tr',
                  {},
                  x.kopf.map(t => el('th', {}, t))
                )
              )
            : null,
          el(
            'tbody',
            {},
            x.zeilen.map(z =>
              z.balken
                ? el('tr', {}, el('th', { colSpan: x.kopf.length }, text(z.balken)))
                : el(
                    'tr',
                    { className: z.ton || '' },
                    z.l.map((t, i) => {
                      const c = el('td', { className: voll(t) ? '' : 'leer' }, el('span', {}, text(t)));
                      c.dataset.k = x.kopf[i] || '';
                      return c;
                    })
                  )
            )
          )
        )
      )
  };
  /* Die erste Karte mit ihrem Titel und der Legende. Am Computer steht sie rechts neben den Angaben, am Handy der Reihe nach. */
  function kartenteil(t) {
    const i = t.findIndex(x => x.a === 'bild');
    if (i < 0 || !/plan|karte/i.test(t[i].alt || '')) return null;
    return [t[i - 1]?.a === 'titel' ? i - 1 : i, t[i + 1]?.a === 'legende' ? i + 2 : i + 1];
  }
  const zeichne = t => t.flatMap(x => ART[x.a](x)).filter(Boolean),
    istTitel = x => x.a === 'titel' || x.a === 'zwischentitel',
    istBild = x => x.a === 'bild' || x.a === 'legende',
    istBreit = x => x.a === 'tabelle' && x.kopf.length > 2;
  /* Jeder Titel bildet mit seinem Inhalt einen Block, der am Computer nie getrennt wird. Grosse Tabellen stehen für sich. */
  function bloecke(t, klasse = 'bloecke') {
    const l = [];
    for (const x of t) {
      const b = l.at(-1),
        nurTitel = b?.every(istTitel);
      if (!b || (!nurTitel && (istTitel(x) || istBreit(x) || istBreit(b.at(-1))))) l.push([x]);
      else b.push(x);
    }
    const n = l.filter(b => !istBreit(b.at(-1))).length;
    return el(
      'div',
      { className: klasse + (n > 2 ? ' drei' : n > 1 ? ' zwei' : '') },
      l.map(b => el('div', { className: 'block' + (istBreit(b.at(-1)) ? ' breit' : '') }, zeichne(b)))
    );
  }
  // Mehrere Bilder in gleich hohen Feldern, jedes mit seiner Legende. Ein einzelnes darf gross sein.
  function galerie(t) {
    const l = [];
    for (const x of t) x.a === 'legende' && l.length ? l.at(-1).push(x) : l.push([x]);
    return el(
      'div',
      { className: 'galerie' + (l.length === 1 ? ' einzeln' : l.length === 2 || l.length === 4 ? ' zwei' : '') },
      l.map(b => el('div', {}, zeichne(b)))
    );
  }
  /* Kapitel eines Konzepts oder Hochwasserplans. Am Computer steht eine Karte rechts neben ihrem Text, am Handy alles der Reihe nach. */
  const offene = new Set(); // bleibt, wenn man aus einem Dokument zurückkommt
  function kapitel([titel, ...t], nr) {
    const i = t.findIndex(x => x.a === 'bild'),
      j = i < 0 ? 0 : t[i + 1]?.a === 'legende' ? i + 2 : i + 1,
      rest = t.slice(j),
      breit = rest.findIndex(istBreit),
      ende = breit < 0 ? rest.length : breit - (rest[breit - 1] && istTitel(rest[breit - 1]) ? 1 : 0),
      worte = rest.slice(0, ende).filter(x => !istBild(x)),
      vor = t.slice(0, Math.max(i, 0)),
      daneben =
        i >= 0 &&
        !vor.some(istBreit) &&
        vor.length + worte.length > 0 &&
        (t[i].alt?.startsWith('Karte') || !rest.some(x => x.a === 'bild')),
      teile = [];
    if (daneben) {
      const bilder = rest.slice(0, ende).filter(istBild);
      teile.push(
        el(
          'div',
          { className: 'mitbild' },
          vor.length ? el('div', { className: 'vor' }, zeichne(vor)) : null,
          el('div', { className: 'bildteil' }, zeichne(t.slice(i, j))),
          worte.length ? el('div', { className: 'nach' }, zeichne(worte)) : null
        )
      );
      if (bilder.length) teile.push(galerie(bilder));
    }
    // Der Rest der Reihe nach: Bilder zusammen, Text in Blöcken
    const offen = daneben ? rest.slice(ende) : t;
    for (let a = 0, b; a < offen.length; a = b) {
      const bild = istBild(offen[a]);
      for (b = a + 1; b < offen.length && istBild(offen[b]) === bild;) b++;
      teile.push((bild ? galerie : bloecke)(offen.slice(a, b)));
    }
    const name =
        nr +
        '/' +
        text(titel.t)
          .map(x => x.textContent ?? x)
          .join(''),
      [kopf] = zeichne([titel]),
      knopf = el('button', { type: 'button' }, [...kopf.childNodes]),
      s = el('section', { className: 'kapitel' }, kopf, teile);
    kopf.append(knopf);
    s.klappen = auf => {
      s.classList.toggle('offen', auf);
      knopf.ariaExpanded = String(auf);
      offene[auf ? 'add' : 'delete'](name);
    };
    s.klappen(offene.has(name));
    knopf.onclick = () => {
      s.klappen(!s.classList.contains('offen'));
      s.scrollIntoView({ block: s.classList.contains('offen') ? 'start' : 'nearest' });
    };
    return s;
  }
  // Verzeichnis am linken Rand, nur am Computer. Es zeigt, wo man gerade liest.
  function verzeichnis(ziele) {
    const knoepfe = ziele.map(([name, e, stufe]) =>
        el(
          'button',
          {
            type: 'button',
            className: stufe > 1 ? 'unter' : '',
            onclick: () => e.scrollIntoView({ behavior: 'smooth' })
          },
          text(name)
        )
      ),
      hier = new Set(),
      b = new IntersectionObserver(
        l => {
          for (const x of l) hier[x.isIntersecting ? 'add' : 'delete'](x.target);
          const jetzt = ziele.findIndex(z => hier.has(z[1]));
          knoepfe.forEach((k, i) => (k.ariaCurrent = i === jetzt ? 'true' : null));
        },
        { rootMargin: '-20% 0px -60%' }
      );
    for (const z of ziele) b.observe(z[1]);
    return el('nav', { className: 'verzeichnis', ariaLabel: 'Kapitel' }, knoepfe);
  }
  // Angaben, zu denen es ein eigenes Dokument geben kann, mit dessen Titel in der Liste «Wichtige Dokumente»
  const DOKUMENT = { 'PV-Anlage': 'Photovoltaik-Anlage' };
  /* Ein Tipp auf eine Angabe führt zu ihren Bildern («Schlüsselrohr») oder öffnet ihr Dokument («PV-Anlage»). Gibt es davon mehrere,
     führt er zur Liste. Am Computer ist das Ziel oft schon zu sehen, darum leuchtet es kurz auf. */
  function mitZielen(blatt) {
    const titel = [...blatt.querySelectorAll('h2')],
      dokumente = [...blatt.querySelectorAll('.dokumente a')];
    for (const dt of blatt.querySelectorAll('dl dt')) {
      const name = dt.textContent,
        dd = dt.nextElementSibling,
        bilder = titel.find(h => h.textContent.startsWith(name) && h.nextElementSibling?.matches('figure')),
        dok = dokumente.filter(a => a.dataset.titel === DOKUMENT[name]),
        ziele = bilder ? [bilder.nextElementSibling] : dok;
      if (!ziele.length) continue;
      const zeige = () => {
        (bilder || ziele[0]).scrollIntoView({ behavior: 'smooth', block: bilder ? 'start' : 'center' });
        for (const z of ziele) {
          z.classList.remove('gezeigt');
          void z.offsetWidth; // sonst beginnt das Aufleuchten beim zweiten Tipp nicht neu
          z.classList.add('gezeigt');
        }
      };
      dd.replaceChildren(
        dok.length === 1
          ? el('a', { href: dok[0].href, ariaLabel: `${name} ${dd.textContent}, Dokument öffnen` }, dd.textContent)
          : el(
              'button',
              {
                type: 'button',
                ariaLabel: `${name} ${dd.textContent}, ${bilder ? 'Bilder' : 'Dokumente'} zeigen`,
                onclick: zeige
              },
              dd.textContent
            )
      );
      dt.parentElement.classList.add('fuehrt');
    }
    return blatt;
  }
  /* Am Handy und Tablet führt eine Leiste zu den Abschnitten eines langen Plans. Konzepte haben dafür ihre Kapitel. */
  const KURZ = {
      Sofortmassnahmen: 'Sofort',
      Situationsplan: 'Karte',
      'Zufahrt und Löschwasser': 'Löschwasser',
      'Wichtige Dokumente': 'Dokumente'
    },
    AB_ABSCHNITTEN = 5;
  function mitSpruengen(blatt) {
    const titel = blatt.classList.contains('buch') ? [] : [...blatt.querySelectorAll('h2')];
    if (titel.length >= AB_ABSCHNITTEN)
      blatt.querySelector('header').after(
        el(
          'nav',
          { className: 'spruenge', ariaLabel: 'Abschnitte' },
          // In der Reihenfolge, in der sie am Handy stehen
          titel.map(h =>
            el(
              'button',
              { type: 'button', onclick: () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
              KURZ[h.textContent] || h.textContent
            )
          )
        )
      );
    return blatt;
  }
  const zeigen = b => mitSpruengen(mitZielen(aufbauen(b)));
  function aufbauen(b) {
    const wo = b.teile.flatMap((x, i) => (x.kapitel ? [i] : [])),
      buch = wo.length > 1,
      vorne = buch ? b.teile.slice(0, wo[0]) : b.teile,
      k = kartenteil(vorne),
      kopf = el(
        'header',
        {},
        el('small', {}, b.nr),
        el('h1', {}, b.titel),
        b.unter ? el('p', {}, b.unter) : null,
        b.weg ? wortknopf('a', 'Route', { href: b.weg, target: '_blank', rel: 'noopener noreferrer' }) : null
      ),
      fuss = el('footer', {}, b.stand),
      blatt = k
        ? [
            el('div', {}, kopf, zeichne(vorne.slice(0, k[0]))),
            el('div', { className: 'kartenteil' }, zeichne(vorne.slice(...k))),
            buch ? bloecke(vorne.slice(k[1])) : bloecke(vorne.slice(k[1]), 'weiteres'),
            buch ? null : fuss
          ]
        : [kopf, buch ? bloecke(vorne) : zeichne(vorne), buch ? null : fuss];
    if (!buch) return el('article', { className: 'blatt' + (k ? ' mitkarte' : '') }, blatt);
    const anfang = el('div', { className: 'anfang' + (k ? ' mitkarte' : '') }, blatt),
      teile = wo.map((von, i) => kapitel(b.teile.slice(von, wo[i + 1]), b.nr)),
      alle = el('button', { type: 'button' }, 'Alle öffnen');
    alle.onclick = () => {
      const auf = teile.some(t => !t.classList.contains('offen'));
      for (const t of teile) t.klappen(auf);
      alle.textContent = auf ? 'Alle schliessen' : 'Alle öffnen';
    };
    // Am Handy führt dieser Knopf von überall zurück zur Liste der Kapitel
    const liste = el('div', { className: 'kapitelkopf' }, el('h2', {}, 'Kapitel'), alle),
      sprung = el(
        'button',
        {
          type: 'button',
          className: 'knopf symbol sprung',
          onclick: () => liste.scrollIntoView({ behavior: 'smooth' })
        },
        symbol('Kapitel'),
        'Kapitel'
      );
    new IntersectionObserver(l => (sprung.hidden = l.at(-1).isIntersecting)).observe(liste);
    return el(
      'article',
      { className: 'blatt buch' },
      verzeichnis([['Überblick', anfang], ...teile.map((e, i) => [b.teile[wo[i]].t, e, b.teile[wo[i]].kapitel])]),
      el('div', { className: 'buchseite' }, anfang, liste, teile, fuss),
      sprung
    );
  }
  return { zeigen, el, text, gross, breite, symbolknopf, wortknopf };
})();
