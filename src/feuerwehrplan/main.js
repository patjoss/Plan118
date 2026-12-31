import '../gemeinsam/lader.js';
import { einrichten as uebersichtskarteEinrichten } from './uebersichtskarte.js';
import { einrichten as bedienungEinrichten } from './bedienung.js';
import { einrichten as werkzeugEinrichten } from './werkzeug.js';
import '../teile/verkehr.js';
import './kartenebenen.js';

uebersichtskarteEinrichten();
bedienungEinrichten();
werkzeugEinrichten();
