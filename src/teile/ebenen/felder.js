/* Felder im Kartenpanel: aendern(ids) speichert die Auswahl in der Karte */
import { el } from '#werkzeug';
import { ebStand } from './bild.js';
import { ebenenDialog } from './dialog.js';
import { ebAktiv, ebenen } from './grund.js';
import { ebKoepfe } from '../ebenenquellen.js';

let ebStil = false;
export function ebCss() {
  if (ebStil) return;
  ebStil = true;
  document.head.append(
    el(
      'style',
      {},
      '#d-ebenen{width:min(680px,94vw);overflow:auto}#d-ebenen ul{list-style:none;margin:10px 0;padding:0}#d-ebenen li{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid light-dark(#ddd,#363d45)}#d-ebenen li span{flex:1}#d-ebenen .eb-kopf{font-weight:600}#d-ebenen .eb-teil{margin-left:22px;border-top:1px dashed light-dark(#ddd,#363d45)}#d-ebenen .eb-dazu{border:0;padding:0 0 10px;margin-left:22px}#d-ebenen .eb-dazu button{border:0;background:none;padding:2px 0;color:light-dark(#2456a6,#8db8f5);font-size:14px}#d-ebenen li small{display:block;color:light-dark(#555,#aab2bc)}#d-ebenen form>label{display:block;margin:8px 0}#d-ebenen form>label>input:not([type=range],[type=color]),#d-ebenen form>label>select{display:block;width:100%}#d-ebenen .eb-probe{display:block;max-width:100%;border:1px solid #888;margin-top:8px;background:#fff}.eb-fehler{color:light-dark(#b00020,#ff9aa5)}.eb-legende summary{cursor:pointer;font-size:14px}.eb-legende img{display:block;max-width:100%;margin:2px 0 8px}.eb-legende b{font-size:13px}.eb-farbe{display:flex;align-items:center;gap:7px;font-size:13px;margin:3px 0}' +
        '.eb-gruppe h3{margin:18px 0 4px;font-size:16px}.eb-schalter{display:flex;align-items:center;gap:10px;border-top:1px solid light-dark(#dfe2e6,#363d45)}.eb-schalter label{flex:1;display:flex;align-items:center;gap:12px;margin:0;padding:9px 0;font-size:16px;cursor:pointer}.eb-schalter small{display:block;color:light-dark(#555c66,#aab2bc);font-size:13px}' +
        'input[role=switch]{appearance:none;flex:none;position:relative;width:42px!important;min-width:42px;height:24px;min-height:24px!important;margin:0;padding:0;border:0!important;border-radius:12px!important;background:#8a919b;cursor:pointer;transition:background .15s}input[role=switch]::after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:9px;background:#fff;transition:left .15s}input[role=switch]:checked{background:#1f7a3a}input[role=switch]:checked::after{left:21px}' +
        '.eb-form{display:grid;gap:12px}.eb-form>*{margin:0!important}.eb-form p:empty{display:none}.eb-form details{border:1px solid light-dark(#dfe2e6,#363d45);border-radius:10px}.eb-form summary{display:flex;align-items:center;gap:10px;padding:10px 14px;font-weight:600;cursor:pointer}.eb-form summary::after{content:"";width:8px;height:8px;margin-left:auto;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s}.eb-form details[open]>summary::after{transform:rotate(-135deg)}.eb-klappe{display:grid;gap:12px;padding:2px 14px 14px}.eb-klappe>*{margin:0!important}.eb-klappe>button{justify-self:start}.eb-klappe input:not([type]),.eb-klappe select,.eb-klappe input[type=range],.eb-form input[name]:not([type=radio],[type=checkbox]){display:block;width:100%}.eb-punkte{display:flex;gap:4px}.eb-punkte i{width:12px;height:12px;border-radius:6px}' +
        '.eb-adresse{display:flex;gap:8px}.eb-adresse input{flex:1;min-width:0}.eb-oder{display:flex;align-items:center;gap:12px;color:light-dark(#555c66,#aab2bc);font-size:13px}.eb-oder::before,.eb-oder::after{content:"";flex:1;border-top:1px solid light-dark(#dfe2e6,#363d45)}#d-ebenen .eb-ablage{display:grid;gap:4px;justify-items:center;width:100%;height:auto;padding:22px;border:2px dashed light-dark(#b6bcc5,#4b5563);border-radius:12px;background:light-dark(#f7f8fa,#1d2228)}#d-ebenen .eb-ablage.drueber{border-color:light-dark(#0b57a8,#8db8f5)}.eb-ablage small{font-weight:400;color:light-dark(#555c66,#aab2bc)}' +
        '.eb-quelle{display:flex;align-items:center;gap:8px;padding:10px 14px;border-radius:10px;background:light-dark(#f1f3f6,#1d2228)}.eb-quelle span{flex:1;min-width:0;overflow-wrap:anywhere}.eb-quelle small{display:block;color:light-dark(#555c66,#aab2bc)}.eb-auswahl{border:1px solid light-dark(#dfe2e6,#363d45);border-radius:10px;padding:10px 14px}.eb-auswahl .zeile{margin:0 0 4px}.eb-zeilen{max-height:220px;overflow:auto}.eb-zeilen label{display:flex;align-items:center;gap:10px;margin:0;padding:6px 0;cursor:pointer}.eb-zeilen label[hidden]{display:none}' +
        '.eb-farbe i{flex:none;width:18px;height:8px}#d-ebenen .eb-farbe input{flex:none;display:block;width:44px;min-width:0;height:24px;padding:1px;margin:0}#d-ebenen .eb-werte{max-height:190px;overflow:auto;border:1px solid light-dark(#ddd,#363d45);padding:4px 8px}'
    )
  );
}
export function ebenenFelder(ids, aendern, fehler) {
  ebCss();
  const an = new Set(ids || []),
    aktiv = ebAktiv(ids).filter(e => e.legende?.length || e.farben),
    p = el('p', { className: 'klein hilfe eb-stand' });
  if (fehler != null) p.classList.remove('eb-stand');
  queueMicrotask(ebStand);
  return [
    el('h3', {}, 'Kartenebenen'),
    ...ebKoepfe()
      .filter(e => !e.aus)
      .map(e =>
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: an.has(e.id),
            onchange(v) {
              aendern(ebenen.filter(o => (o.id === e.id ? v.target.checked : an.has(o.id))).map(o => o.id));
            }
          }),
          el('span', {}, e.name)
        )
      ),
    p,
    ...(aktiv.length
      ? [
          el(
            'details',
            { className: 'eb-legende' },
            el('summary', {}, 'Legende'),
            ...aktiv.map(e =>
              el(
                'div',
                {},
                el('b', {}, e.name),
                ...Object.entries(e.farben || {}).map(([t, f]) => {
                  const i = el('i');
                  i.style.background = f;
                  return el('div', { className: 'eb-farbe' }, i, t);
                }),
                ...(e.legende || []).map(u => {
                  const i = el('img', { alt: 'Legende ' + e.name, src: u, loading: 'lazy' });
                  i.onerror = () => i.remove();
                  return i;
                })
              )
            )
          )
        ]
      : []),
    el(
      'div',
      { className: 'knoepfe zeile' },
      el('button', { type: 'button', onclick: () => ebenenDialog() }, 'Ebenen verwalten')
    )
  ];
}
