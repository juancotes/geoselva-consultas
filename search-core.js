/* GeoSelva 0.7: jerarquía de búsqueda, sin dependencias ni solicitudes por pulsación.
   La coincidencia se hace con el NOMBRE; el texto después de la coma es CONTEXTO. */
(function (root) {
  'use strict';
  const clean = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const kindOrder = {department: 0, municipality: 1, populated: 2, territory: 3, osm: 4};
  const words = s => clean(s).split(' ').filter(Boolean);
  function splitQuery(input) {
    const fragments = String(input ?? '').split(',').map(clean).filter(Boolean);
    return {name: fragments.shift() || '', context: fragments};
  }
  function nameQuality(name, q) {
    const n = clean(name);
    if (!n || !q) return Infinity;
    if (n === q) return 0;
    if (n.startsWith(q + ' ')) return 1;
    if (n.startsWith(q)) return 2;
    if (n.split(' ').some(w => w.startsWith(q))) return 3;
    const ts = words(q);
    if (ts.every(t => n.split(' ').some(w => w.startsWith(t)))) return 4;
    if (ts.every(t => n.includes(t))) return 5;
    return Infinity;
  }
  function contextQuality(r, clauses) {
    if (!clauses.length) return 0;
    const dep = clean(r.dept), mun = clean(r.municipality);
    let value = 0;
    for (const clause of clauses) {
      // Contextos que parecen municipios no deben casar solo con otro campo de descripción.
      if (mun && mun === clause) value += 0;
      else if (dep && dep === clause) value += 1;
      else if (mun && mun.startsWith(clause)) value += 2;
      else if (dep && dep.startsWith(clause)) value += 3;
      else if ((mun + ' ' + dep).includes(clause)) value += 5;
      else return Infinity;
    }
    return value;
  }
  function matches(records, input, scope = '', max = 12) {
    const {name, context} = splitQuery(input), chosen = clean(scope);
    if (name.length < 2) return [];
    const found = [];
    for (const r of records) {
      if (chosen && clean(r.dept) !== chosen && !(r.kind === 'department' && clean(r.name) === chosen)) continue;
      const nq = nameQuality(r.name, name); if (!Number.isFinite(nq)) continue;
      const cq = contextQuality(r, context); if (!Number.isFinite(cq)) continue;
      found.push({r, nq, cq, level: kindOrder[r.kind] ?? 5});
    }
    // Prioridad determinista: nombre exacto > contexto > jerarquía. No eleva una
    // coincidencia aproximada de departamento encima de un municipio exacto.
    found.sort((a,b) => a.nq-b.nq || a.cq-b.cq || a.level-b.level ||
      clean(a.r.name).localeCompare(clean(b.r.name), 'es') || clean(a.r.dept).localeCompare(clean(b.r.dept), 'es'));
    return found.slice(0,max).map(x=>x.r);
  }
  root.GeoSearch = {clean, splitQuery, nameQuality, contextQuality, matches};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GeoSearch;
})(typeof globalThis !== 'undefined' ? globalThis : this);
