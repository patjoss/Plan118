/* Schweizer Landeskoordinaten für proj4: LV95 und das frühere LV03 */
const LV = (x, y) =>
  `+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=${x} +y_0=${y} +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs`;
proj4.defs('EPSG:2056', LV(2600000, 1200000));
proj4.defs('EPSG:21781', LV(600000, 200000));
