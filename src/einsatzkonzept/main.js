import '../gemeinsam/lader.js';
import { einrichten as seitenEinrichten } from './seiten.js';
import { einrichten as textfeldEinrichten } from './textfeld.js';
import { einrichten as werkzeugEinrichten } from './werkzeug.js';
import '../teile/verkehr.js';
import './karte/grundkarten.js';

seitenEinrichten();
textfeldEinrichten();
werkzeugEinrichten();
