import '../gemeinsam/lader.js';
import { einrichten as zeichnenEinrichten } from './zeichnen.js';
import { einrichten as bedienungEinrichten } from './bedienung.js';
import { einrichten as werkzeugEinrichten } from './werkzeug.js';
import './grundkarten.js';
import '../teile/signaturen.js';

zeichnenEinrichten();
bedienungEinrichten();
werkzeugEinrichten();
