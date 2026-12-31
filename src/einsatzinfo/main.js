import '../gemeinsam/lader.js';
import { einrichten as bedienungEinrichten } from './bedienung.js';
import { einrichten as werkzeugEinrichten } from './werkzeug.js';
import '../teile/signaturen.js';

bedienungEinrichten();
werkzeugEinrichten();
