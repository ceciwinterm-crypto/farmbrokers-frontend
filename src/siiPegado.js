// Lee el texto copiado desde el mapa del SII (www4.sii.cl/mapasui) y devuelve los datos del predio,
// con los mismos nombres de campo que entrega /buscar-rol. Solo toma lo que viene escrito: si un dato
// no está en el texto, queda vacío. Devuelve null si el texto no es la ficha de un predio.
const limpiar = (s) => String(s || '').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/\r/g, '');

export function leerTextoSII(texto) {
  const todo = limpiar(texto);
  const ini = todo.search(/Catastro\s+Legal/i);
  const desde = ini >= 0 ? ini : todo.search(/Rol\s+Predial[\s\S]{0,80}?\d{1,5}\s*-\s*\d{1,5}/i);
  if (desde < 0) return null;
  let t = todo.slice(desde);
  const fin = t.search(/El\s+aval[uú]o\s+indicado|\bOcultar\b/i);
  if (fin > 0) t = t.slice(0, fin);

  // Al copiar desde el navegador los rótulos y los valores quedan pegados ("CABILDO212-123Dirección o Nombre…").
  // Los rótulos van con mayúscula inicial y los valores en mayúsculas: se separa cada rótulo en su propia línea.
  t = t.replace(/(Catastro\s+Legal|Catastro\s+Valorizado|Comuna|Rol\s+Predial|Dirección\s+o\s+Nombre\s+de\s+la\s+Propiedad|Ubicación|Reavalúo|Destino|Avalúo\s+(?:Total|Afecto|Exento)|RAV\s)/g, '\n$1')
    .replace(/(Catastro\s+Legal|Catastro\s+Valorizado|Comuna|Rol\s+Predial|Dirección\s+o\s+Nombre\s+de\s+la\s+Propiedad|Ubicación|Reavalúo|Destino|Avalúo\s+(?:Total|Afecto|Exento))\s*:?/g, '$1\n')
    .replace(/(Rol\s+Predial[\s\S]*?)(\d{1,5}\s*-\s*\d{1,5})/, '$1\n$2\n');

  const r = { rol: '', comuna: '', avaluoFiscal: '', avaluoAfecto: '', avaluoExento: '', superficie: '', destino: '', direccion: '', periodo: '', reavaluo: '', areaHomogenea: '', lat: '', lon: '' };
  // Rótulos de la ficha: sirven para saber dónde termina cada valor
  const rotulo = /^(Catastro\s+Legal|Catastro\s+Valorizado|Comuna|Rol\s+Predial|Direcci[oó]n\s+o\s+Nombre\s+de\s+la\s+Propiedad|Ubicaci[oó]n|Reaval[uú]o|Destino|Aval[uú]o\s+(Total|Afecto|Exento)|Aval[uú]os\s+en\s+pesos.*)$/i;
  const filas = t.split(/[\n\t]+/).map((x) => x.trim()).filter(Boolean);

  const iRol = filas.findIndex((x) => /^(Rol\s+Predial\s*:?\s*)?\d{1,5}\s*-\s*\d{1,5}$/i.test(x));
  if (iRol < 0) return null;
  r.rol = filas[iRol].replace(/^Rol\s+Predial\s*:?/i, '').replace(/\s/g, '');

  const iCom = filas.findIndex((x) => /^Comuna\b/i.test(x));
  if (iCom >= 0) {
    const junto = filas[iCom].replace(/^Comuna\s*:?\s*/i, '').replace(/Rol\s+Predial/i, '').trim();
    r.comuna = junto || filas.slice(iCom + 1, iCom + 5).find((x) => !rotulo.test(x) && !/\d/.test(x)) || '';
  }
  const iDir = filas.findIndex((x) => /^Direcci[oó]n\s+o\s+Nombre/i.test(x));
  if (iDir >= 0) {
    const junto = filas[iDir].replace(/^Direcci[oó]n\s+o\s+Nombre\s+de\s+la\s+Propiedad\s*:?\s*/i, '').trim();
    const sig = filas[iDir + 1] || '';
    r.direccion = junto || (rotulo.test(sig) ? '' : sig);
  }
  const rea = t.match(/RAV\s+(?:NO\s+)?[A-ZÁÉÍÓÚÑ]+(?:\s+[A-ZÁÉÍÓÚÑ]+)*\s+\d{4}/);
  if (rea) r.reavaluo = rea[0].replace(/\s+/g, ' ');
  const iDes = filas.findIndex((x) => /^Destino\b/i.test(x));
  if (iDes >= 0) {
    const junto = filas[iDes].replace(/^Destino\s*:?\s*/i, '').trim();
    const sig = filas[iDes + 1] || '';
    r.destino = junto || (rotulo.test(sig) || /\d/.test(sig) ? '' : sig);
  }
  // En la ficha los montos vienen después de su rótulo; al copiar, a veces dos rótulos quedan juntos.
  // Por eso se toman en orden (Total, Afecto, Exento) y se exige que Afecto + Exento = Total.
  const iVal = t.search(/Aval[uú]o\s+Total/i);
  const montos = iVal >= 0 ? [...t.slice(iVal).matchAll(/\$\s*(\d{1,3}(?:\.\d{3})*|\d+)/g)].map((m) => Number(m[1].replace(/\./g, ''))) : [];
  if (montos.length) {
    r.avaluoFiscal = String(montos[0]);
    if (montos.length >= 3 && montos[1] + montos[2] === montos[0]) { r.avaluoAfecto = String(montos[1]); r.avaluoExento = String(montos[2]); }
  }
  const per = t.match(/Aval[uú]os\s+en\s+pesos\s+del\s+([\s\S]{3,40}?\b20\d{2})/i);
  if (per) r.periodo = per[1].replace(/\s+/g, ' ').trim();
  // El globo del mapa muestra "Rol Predial: 202-412  -32.42822 -70.97827": solo vale si es del mismo rol
  const g = todo.match(/Rol\s+Predial\s*:\s*(\d{1,5}\s*-\s*\d{1,5})\s+(-\d{2}\.\d+)\s*,?\s*(-\d{2}\.\d+)/i);
  if (g && g[1].replace(/\s/g, '') === r.rol) {
    const la = Number(g[2]), lo = Number(g[3]);
    if (la <= -17 && la >= -56 && lo <= -66 && lo >= -76) { r.lat = g[2]; r.lon = g[3]; }
  }
  return r;
}

const n = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z]/g, '');
// Misma comuna aunque cambie la ortografía entre fuentes (Marchigüe / Marchihue)
export const mismaComuna = (a, b) => n(a).replace(/GU([EI])/g, 'HU$1') === n(b).replace(/GU([EI])/g, 'HU$1');
export const mismoRol = (a, b) => { const f = (x) => String(x || '').split('-').map((p) => String(parseInt(p, 10))).join('-'); return f(a) === f(b); };
