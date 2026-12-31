/* Markdown aus demselben Blatt, das auch die Online-Seite zeigt (online/blatt.js) */
export const Handy = (() => {
  const flucht = t =>
    String(t)
      .replace(/([\\`*_[\]<>|])/g, '\\$1')
      .replace(/^(\s*)([#+-]|\d+\.)(?=\s)/gm, '$1\\$2');
  const lauftext = t =>
    (Array.isArray(t) ? t : [{ t }])
      .map(s => {
        const m = String(s.t).match(/^(\s*)([\s\S]*?)(\s*)$/);
        return s.b && m[2] ? `${m[1]}**${flucht(m[2])}**${m[3]}` : flucht(s.t);
      })
      .join('');
  const zelle = t => lauftext(t).replace(/\n/g, '<br>');
  /* Liefert {text, bilder:[{name, src}]}. Bilder kommen als eigene Dateien daneben. */
  function markdown(b) {
    const bilder = [],
      z = [`# ${flucht(b.nr)} ${flucht(b.titel)}`];
    if (b.unter) z.push(flucht(b.unter));
    for (const x of b.teile) {
      if (x.a === 'titel') z.push('## ' + flucht(x.t));
      else if (x.a === 'zwischentitel') z.push('### ' + lauftext(x.t));
      else if (x.a === 'absatz') z.push(lauftext(x.t).replace(/\n/g, '  \n'));
      else if (x.a === 'liste') {
        let n = (x.ab || 1) - 1;
        z.push(
          x.l
            .map(q =>
              q.unter
                ? `    - ${lauftext(q.t)}`
                : x.nummern
                  ? `${++n}. ${lauftext(q.t)}`
                  : x.haken
                    ? `- [ ] ${lauftext(q.t)}`
                    : `- ${lauftext(q.t)}`
            )
            .join('\n')
        );
      } else if (x.a === 'link') z.push(`[${flucht(x.t)}](<${x.href}>)`);
      else if (x.a === 'werte') z.push(x.l.map(([k, v]) => `- **${flucht(k)}:** ${flucht(v)}`).join('\n'));
      else if (x.a === 'kontakte')
        z.push(x.l.map(c => '- ' + [c.funktion, c.name, c.telefon].filter(Boolean).map(flucht).join(', ')).join('\n'));
      else if (x.a === 'bild') {
        const name = `bild-${bilder.length + 1}.${/^data:image\/png/.test(x.src) ? 'png' : 'jpg'}`;
        bilder.push({ name, src: x.src });
        z.push(`![${flucht(x.alt || 'Bild')}](${name})`);
        if (x.t) z.push(lauftext(x.t));
      } else if (x.a === 'legende') z.push('Legende: ' + x.l.map(q => flucht(q.t)).join(', '));
      else if (x.a === 'tabelle') {
        const r = t => '| ' + t.join(' | ') + ' |';
        z.push(
          [
            r(x.kopf.map(flucht)),
            r(x.kopf.map(() => '---')),
            ...x.zeilen.map(q =>
              r(
                q.balken
                  ? [`**${zelle(q.balken.map?.(s => ({ t: s.t })) ?? q.balken)}**`, ...x.kopf.slice(1).map(() => '')]
                  : q.l.map(zelle)
              )
            )
          ].join('\n')
        );
      }
    }
    if (b.stand) z.push('---', flucht(b.stand));
    return { text: z.join('\n\n') + '\n', bilder };
  }
  return { markdown };
})();
