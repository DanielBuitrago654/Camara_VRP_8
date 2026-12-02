// Modelo 3D de la cámara VRP 8" construido con primitivas de three.js
// a partir de las cotas del plano VRP6-8PUL (planta, corte A-A y corte B-B).
//
// Sistema de coordenadas (metros):
//   x  -> a lo largo de la tubería (entrada en -x, salida en +x)
//   y  -> vertical, y = 0 es el fondo interior de la cámara
//   z  -> transversal (z negativo = borde superior de la planta)
//   El origen está en el centro de la cámara, sobre el fondo.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const EJE = 1.02;            // cota del eje de la tubería de 8" sobre el fondo
const EJE12 = EJE + 0.05;           // eje de la tubería de 12" (reducción excéntrica, fondo plano)

// Punto donde se ubica a la persona en VR / visor (dentro de la cámara, junto a la escalera)
export const PUNTO_VISITANTE = { x: -0.25, z: 1.15 };

// Radios aproximados (m): tubería y bridas ANSI clase 150
const R8 = 0.115, RF8 = 0.1715, TF8 = 0.029;
const RF3 = 0.095, TF3 = 0.024;
const R12 = 0.165;

const SUM = { x: 1.16, z: 1.07 };              // sumidero de achique (planta)
const TAPA = { x: 0.60, z: 0.84, r: 0.40 };    // tapa de acceso (planta / cortes)
const ESCALERA_X = 0.55;

// ---------------------------------------------------------------------------
// Materiales y utilidades
// ---------------------------------------------------------------------------
function std(color, metal = 0.35, rough = 0.5, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, ...extra });
}

// Cada accesorio recibe materiales propios para poder resaltarlo sin afectar a los demás.
function paleta(color) {
  return {
    cuerpo: std(color, 0.3, 0.45),
    perno: std(0xaab1ba, 0.85, 0.3),
    volante: std(0xb3261e, 0.3, 0.5),
    bronce: std(0xb8863b, 0.8, 0.35),
    cobre: std(0xc4773b, 0.85, 0.3),
    negro: std(0x1d2024, 0.1, 0.75),
    blanco: std(0xf4f4f4, 0.0, 0.4),
  };
}

const AZUL_VALVULA = 0x1e4fa0;
const AZUL_ACCESORIO = 0x2f6fbf;
const AZUL_DESMONTAJE = 0x3b7dc9;
const AZUL_VRP = 0x16457f;

function malla(geo, mat, padre) {
  const m = new THREE.Mesh(geo, mat);
  padre.add(m);
  return m;
}

// Cilindro horizontal (a lo largo de x) entre x0 y x1
function tuboX(p, mat, r, x0, x1, y = EJE, z = 0, seg = 36) {
  const g = new THREE.CylinderGeometry(r, r, Math.abs(x1 - x0), seg);
  g.rotateZ(Math.PI / 2);
  const m = malla(g, mat, p);
  m.position.set((x0 + x1) / 2, y, z);
  return m;
}

// Cilindro vertical entre y0 y y1 (r abajo, r2 arriba)
function tuboY(p, mat, r, y0, y1, x, z = 0, seg = 32, r2 = r) {
  const g = new THREE.CylinderGeometry(r2, r, y1 - y0, seg);
  const m = malla(g, mat, p);
  m.position.set(x, (y0 + y1) / 2, z);
  return m;
}

// Geometría combinada de n pernos en anillo, paralelos al eje 'x' o 'y'
function pernosAnillo(n, rc, rp, largo, eje) {
  const geos = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const g = new THREE.CylinderGeometry(rp, rp, largo, 8);
    if (eje === 'x') {
      g.rotateZ(Math.PI / 2);
      g.translate(0, Math.cos(a) * rc, Math.sin(a) * rc);
    } else {
      g.translate(Math.cos(a) * rc, 0, Math.sin(a) * rc);
    }
    geos.push(g);
  }
  return mergeGeometries(geos);
}

function bridaX(p, M, x, R = RF8, t = TF8, y = EJE, n = 8) {
  tuboX(p, M.cuerpo, R, x - t / 2, x + t / 2, y, 0, 40);
  const g = pernosAnillo(n, R * 0.85, R > 0.15 ? 0.0095 : 0.007, t + 0.035, 'x');
  g.translate(x, y, 0);
  malla(g, M.perno, p);
}

function bridaY(p, M, y, x, R = RF3, t = TF3, n = 4, z = 0) {
  tuboY(p, M.cuerpo, R, y - t / 2, y + t / 2, x, z, 32);
  const g = pernosAnillo(n, R * 0.8, 0.007, t + 0.03, 'y');
  g.translate(x, y, z);
  malla(g, M.perno, p);
}

// Volante de maniobra. normal: 'x' (plano YZ) o 'y' (horizontal)
function volante(p, M, r, pos, normal) {
  const g = new THREE.Group();
  malla(new THREE.TorusGeometry(r, r * 0.09, 10, 40), M.volante, g);
  const radio = new THREE.BoxGeometry(2 * r, r * 0.1, r * 0.08);
  malla(radio, M.volante, g);
  malla(radio.clone().rotateZ(Math.PI / 2), M.volante, g);
  malla(new THREE.CylinderGeometry(r * 0.18, r * 0.18, r * 0.25, 16).rotateX(Math.PI / 2), M.volante, g);
  if (normal === 'y') g.rotation.x = Math.PI / 2;
  else if (normal === 'x') g.rotation.y = Math.PI / 2;
  g.position.copy(pos);
  p.add(g);
}

// Punto donde se dibuja el globo con el número / la ficha 3D
function ancla(g, x, y, z = 0) {
  const a = new THREE.Object3D();
  a.position.set(x, y, z);
  g.add(a);
  g.userData.ancla = a;
}

function accesorio(id, instancia = '') {
  const g = new THREE.Group();
  g.name = `acc_${id}`;
  g.userData.id = id;
  g.userData.instancia = instancia;
  return g;
}

// Reducción excéntrica de fondo plano: extremo grande en x = 0, pequeño en x = L.
// El eje del extremo pequeño queda en y = 0; el del grande en y = rG - rP.
function reductorExcentrico(L, rG, rP) {
  const g = new THREE.CylinderGeometry(rP, rG, L, 40, 6, false);
  g.rotateZ(-Math.PI / 2); // eje local y -> +x (extremo pequeño en +x)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const t = (x + L / 2) / L;
    p.setY(i, p.getY(i) + (rG - rP) * (1 - t));
    p.setX(i, x + L / 2);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Accesorios (coordenadas del lado de entrada; la salida se obtiene en espejo)
// ---------------------------------------------------------------------------

// 9 · Niple pasamuro con reducción excéntrica 12" x 8"
function construirPasamuro(inst) {
  const g = accesorio('9', inst), M = paleta(AZUL_ACCESORIO);
  const xi = -2.0, xo = -2.45, xf = -1.64;
  tuboX(g, M.cuerpo, R12, xo, xi, EJE12);
  tuboX(g, M.cuerpo, 0.27, -2.262, -2.242, EJE12, 0, 48); // anillo de estanqueidad
  const L = (xf - TF8) - xi;
  const red = malla(reductorExcentrico(L, R12, R8), M.cuerpo, g);
  red.position.set(xi, EJE, 0);
  bridaX(g, M, xf - TF8 / 2);
  ancla(g, -1.86, EJE + 0.36);
  return g;
}

// 3 · Tee 8" x 3"
function construirTee(x0, x1, inst) {
  const g = accesorio('3', inst), M = paleta(AZUL_ACCESORIO);
  const xc = (x0 + x1) / 2;
  tuboX(g, M.cuerpo, 0.122, x0 + TF8, x1 - TF8);
  bridaX(g, M, x0 + TF8 / 2);
  bridaX(g, M, x1 - TF8 / 2);
  const s = malla(new THREE.SphereGeometry(0.14, 32, 16), M.cuerpo, g);
  s.position.set(xc, EJE, 0);
  s.scale.set(1.25, 1, 1);
  const yB = EJE + 0.18;
  tuboY(g, M.cuerpo, 0.075, EJE + 0.05, yB - TF3, xc, 0, 28, 0.058);
  bridaY(g, M, yB - TF3 / 2, xc);
  ancla(g, xc, EJE - 0.34);
  return g;
}

// 2 · Válvula de compuerta 3" (vertical, vástago hacia +x)
function construirValvula3(xc, yB, inst) {
  const g = accesorio('2', inst), M = paleta(AZUL_VALVULA);
  const yT = yB + 0.203, ym = (yB + yT) / 2;
  bridaY(g, M, yB + TF3 / 2, xc);
  bridaY(g, M, yT - TF3 / 2, xc);
  tuboY(g, M.cuerpo, 0.06, yB + TF3, yT - TF3, xc);
  const c = malla(new THREE.SphereGeometry(0.075, 24, 16), M.cuerpo, g);
  c.position.set(xc, ym, 0);
  c.scale.set(1, 1.15, 0.9);
  tuboX(g, M.cuerpo, 0.045, xc, xc + 0.15, ym, 0, 24);     // bonete
  tuboX(g, M.cuerpo, 0.062, xc + 0.065, xc + 0.08, ym, 0, 24);
  tuboX(g, M.perno, 0.009, xc + 0.15, xc + 0.235, ym, 0, 10);
  volante(g, M, 0.065, new THREE.Vector3(xc + 0.235, ym, 0), 'x');
  ancla(g, xc + 0.33, ym + 0.05);
  return g;
}

// 1 · Ventosa triple acción 3"
function construirVentosa(xc, yB, inst) {
  const g = accesorio('1', inst), M = paleta(AZUL_VALVULA);
  bridaY(g, M, yB + TF3 / 2, xc);
  tuboY(g, M.cuerpo, 0.095, yB + TF3, yB + 0.25, xc, 0, 32, 0.088);
  tuboY(g, M.cuerpo, 0.112, yB + 0.25, yB + 0.272, xc, 0, 32);
  const pernos = pernosAnillo(6, 0.1, 0.006, 0.035, 'y');
  pernos.translate(xc, yB + 0.261, 0);
  malla(pernos, M.perno, g);
  const d = malla(new THREE.SphereGeometry(0.09, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.cuerpo, g);
  d.position.set(xc, yB + 0.272, 0);
  d.scale.set(1, 0.55, 1);
  tuboY(g, M.negro, 0.034, yB + 0.30, yB + 0.36, xc, 0, 20);  // descarga
  tuboY(g, M.negro, 0.05, yB + 0.36, yB + 0.375, xc, 0, 20);  // capuchón
  ancla(g, xc, yB + 0.48);
  return g;
}

// Niple bridado 8" (0.20 m, no figura en el cuadro)
function construirNiple8(x0, x1, inst) {
  const g = accesorio('N8', inst), M = paleta(AZUL_ACCESORIO);
  bridaX(g, M, x0 + TF8 / 2);
  bridaX(g, M, x1 - TF8 / 2);
  tuboX(g, M.cuerpo, R8, x0 + TF8, x1 - TF8);
  ancla(g, (x0 + x1) / 2, EJE + 0.26);
  return g;
}

// 4 · Válvula de compuerta 8" (vástago vertical)
function construirValvula8(x0, x1, inst) {
  const g = accesorio('4', inst), M = paleta(AZUL_VALVULA);
  const xc = (x0 + x1) / 2;
  bridaX(g, M, x0 + TF8 / 2);
  bridaX(g, M, x1 - TF8 / 2);
  tuboX(g, M.cuerpo, 0.13, x0 + TF8, x1 - TF8);
  const c = malla(new THREE.SphereGeometry(0.17, 32, 20), M.cuerpo, g);
  c.position.set(xc, EJE, 0);
  c.scale.set(0.72, 1, 1);
  const bon = tuboY(g, M.cuerpo, 0.13, EJE + 0.06, EJE + 0.36, xc, 0, 32, 0.075);
  bon.scale.x = 0.6;
  const bf = tuboY(g, M.cuerpo, 0.15, EJE + 0.19, EJE + 0.215, xc, 0, 32);
  bf.scale.x = 0.62;
  tuboY(g, M.cuerpo, 0.045, EJE + 0.36, EJE + 0.46, xc, 0, 20);
  tuboY(g, M.perno, 0.014, EJE + 0.46, EJE + 0.70, xc, 0, 12);
  volante(g, M, 0.16, new THREE.Vector3(xc, EJE + 0.70, 0), 'y');
  ancla(g, xc, EJE + 0.86);
  return g;
}

// 5 · Filtro tipo Y 8"
function construirFiltro(x0, x1) {
  const g = accesorio('5'), M = paleta(AZUL_ACCESORIO);
  const xc = (x0 + x1) / 2;
  bridaX(g, M, x0 + TF8 / 2);
  bridaX(g, M, x1 - TF8 / 2);
  tuboX(g, M.cuerpo, 0.125, x0 + TF8, x1 - TF8);
  const c = malla(new THREE.SphereGeometry(0.16, 32, 20), M.cuerpo, g);
  c.position.set(xc, EJE, 0);
  c.scale.set(1.45, 1, 1);
  // Pierna del tamiz a 45° hacia abajo y aguas abajo (local -y del grupo rotado)
  const pierna = new THREE.Group();
  pierna.position.set(xc, EJE, 0);
  pierna.rotation.z = Math.PI / 4;
  g.add(pierna);
  tuboY(pierna, M.cuerpo, 0.115, -0.33, -0.05, 0);
  tuboY(pierna, M.cuerpo, 0.155, -0.355, -0.33, 0, 0, 36);
  tuboY(pierna, M.cuerpo, 0.155, -0.375, -0.355, 0, 0, 36);
  const pp = pernosAnillo(8, 0.132, 0.008, 0.06, 'y');
  pp.translate(0, -0.355, 0);
  malla(pp, M.perno, pierna);
  tuboY(pierna, M.bronce, 0.018, -0.42, -0.375, 0, 0, 12); // tapón de purga
  ancla(g, xc, EJE + 0.33);
  return g;
}

// 6 · Unión de desmontaje autoportante 8"
function construirDesmontaje(x0, x1) {
  const g = accesorio('6'), M = paleta(AZUL_DESMONTAJE);
  const xc = (x0 + x1) / 2;
  bridaX(g, M, x0 + TF8 / 2);
  bridaX(g, M, x1 - TF8 / 2);
  tuboX(g, M.cuerpo, 0.14, x0 + TF8, x0 + 0.15);          // camisa
  tuboX(g, M.cuerpo, 0.163, x0 + 0.15, x0 + 0.18, EJE, 0, 40); // brida prensaestopas
  tuboX(g, M.negro, 0.128, x0 + 0.18, x0 + 0.19);         // empaque
  tuboX(g, M.cuerpo, 0.118, x0 + 0.15, x1 - TF8);          // espigo
  const rods = pernosAnillo(4, 0.152, 0.009, x1 - x0, 'x'); // espárragos autoportantes
  rods.translate(xc, EJE, 0);
  malla(rods, M.perno, g);
  for (const xx of [x0 + TF8 + 0.01, x1 - TF8 - 0.01]) {
    const n = pernosAnillo(4, 0.152, 0.017, 0.018, 'x');
    n.translate(xx, EJE, 0);
    malla(n, M.perno, g);
  }
  ancla(g, xc, EJE + 0.31);
  return g;
}

// 7 · VRP 8" (tipo globo, operada por piloto)
function construirVRP(x0, x1) {
  const g = accesorio('7'), M = paleta(AZUL_VRP);
  const xc = (x0 + x1) / 2;
  bridaX(g, M, x0 + TF8 / 2);
  bridaX(g, M, x1 - TF8 / 2);
  tuboX(g, M.cuerpo, 0.125, x0 + TF8, x0 + 0.12);
  tuboX(g, M.cuerpo, 0.125, x1 - 0.12, x1 - TF8);
  const c = malla(new THREE.SphereGeometry(0.19, 36, 24), M.cuerpo, g);
  c.position.set(xc, EJE + 0.01, 0);
  c.scale.set(1.12, 0.95, 1);
  tuboY(g, M.cuerpo, 0.215, EJE + 0.15, EJE + 0.185, xc, 0, 48); // brida de la tapa
  const pc = pernosAnillo(12, 0.198, 0.008, 0.05, 'y');
  pc.translate(xc, EJE + 0.168, 0);
  malla(pc, M.perno, g);
  const dm = malla(new THREE.SphereGeometry(0.2, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.cuerpo, g);
  dm.position.set(xc, EJE + 0.185, 0);
  dm.scale.set(1, 0.5, 1);
  tuboY(g, M.bronce, 0.032, EJE + 0.28, EJE + 0.33, xc, 0, 20); // indicador de posición

  // Circuito piloto (lado -z, como aparece en la planta)
  const zP = -0.24;
  const piloto = new THREE.Group();
  piloto.position.set(xc + 0.02, EJE + 0.22, zP);
  g.add(piloto);
  tuboY(piloto, M.bronce, 0.032, -0.07, 0.05, 0, 0, 20);
  tuboY(piloto, M.bronce, 0.024, 0.05, 0.14, 0, 0, 20);
  tuboY(piloto, M.perno, 0.007, 0.14, 0.19, 0, 0, 10);
  const soporte = malla(new THREE.BoxGeometry(0.03, 0.03, 0.12), M.perno, g);
  soporte.position.set(xc + 0.02, EJE + 0.20, zP + 0.07);

  const tubo = (pts) => malla(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 40, 0.0065, 8, false),
    M.cobre, g);
  tubo([[x0 + 0.07, EJE, -0.13], [x0 + 0.07, EJE + 0.06, -0.2], [xc - 0.08, EJE + 0.16, zP], [xc - 0.012, EJE + 0.17, zP]]);
  tubo([[xc + 0.02, EJE + 0.29, zP], [xc, EJE + 0.34, zP + 0.08], [xc, EJE + 0.31, -0.08], [xc, EJE + 0.27, -0.03]]);
  tubo([[xc + 0.05, EJE + 0.18, zP], [xc + 0.14, EJE + 0.12, zP + 0.02], [x1 - 0.07, EJE + 0.05, -0.18], [x1 - 0.07, EJE, -0.13]]);
  const fp = tuboY(g, M.bronce, 0.016, -0.03, 0.03, 0, 0, 12); // filtro del piloto
  fp.position.set(x0 + 0.12, EJE + 0.10, -0.205);
  fp.rotation.z = -0.8;

  // Manómetro aguas abajo
  tuboY(g, M.bronce, 0.008, EJE + 0.12, EJE + 0.215, x1 - 0.075, 0, 10);
  const caja = malla(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 32).rotateX(Math.PI / 2), M.perno, g);
  caja.position.set(x1 - 0.075, EJE + 0.26, 0);
  const dial = malla(new THREE.CircleGeometry(0.039, 32), M.blanco, g);
  dial.position.set(x1 - 0.075, EJE + 0.26, 0.0155);
  ancla(g, xc, EJE + 0.52);
  return g;
}

// 8 · Unión universal 12" (fuera de la cámara, L mín. = 1.00 m)
function construirUnion12(inst) {
  const g = accesorio('8', inst), M = paleta(AZUL_ACCESORIO);
  const xc = -3.35;
  tuboX(g, M.cuerpo, 0.2, xc - 0.13, xc + 0.13, EJE12, 0, 40);
  tuboX(g, M.cuerpo, 0.235, xc - 0.17, xc - 0.14, EJE12, 0, 40);
  tuboX(g, M.cuerpo, 0.235, xc + 0.14, xc + 0.17, EJE12, 0, 40);
  const b = pernosAnillo(6, 0.222, 0.01, 0.40, 'x');
  b.translate(xc, EJE12, 0);
  malla(b, M.perno, g);
  ancla(g, xc, EJE12 - 0.42);
  return g;
}

// Tubería de la red Ø12"
function construirTuberia12(inst) {
  const g = accesorio('TUB12', inst);
  tuboX(g, std(0x5d6876, 0.3, 0.6), R12, -4.7, -2.45, EJE12, 0, 40);
  ancla(g, -4.25, EJE12 + 0.32);
  return g;
}

function flecha(x, y) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0x00a8e8 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 12).rotateZ(Math.PI / 2), m));
  const punta = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 16).rotateZ(-Math.PI / 2), m);
  punta.position.x = 0.27;
  g.add(punta);
  g.position.set(x, y, 0);
  return g;
}

// ---------------------------------------------------------------------------
// Estructura en concreto
// ---------------------------------------------------------------------------
function caja(w, h, d, x, y, z, mat, p) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  p.add(m);
  return m;
}

function construirEstructura() {
  // Cámara: muros, corona, placa de fondo y concreto de limpieza
  const cam = new THREE.Group();
  cam.userData.id = 'CAM';
  const matMuros = std(0xc9c3b8, 0, 0.95, { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const muros = [
    caja(4.5, 2.65, 0.25, 0, 1.325, -1.5375, matMuros, cam),
    caja(4.5, 2.65, 0.25, 0, 1.325, 1.5375, matMuros, cam),
    caja(0.25, 2.65, 2.85, -2.125, 1.325, 0, matMuros, cam),
    caja(0.25, 2.65, 2.85, 2.125, 1.325, 0, matMuros, cam),
    caja(4.5, 0.2, 0.14, 0, 2.75, -1.605, matMuros, cam),
    caja(4.5, 0.2, 0.14, 0, 2.75, 1.605, matMuros, cam),
    caja(0.14, 0.2, 3.07, -2.18, 2.75, 0, matMuros, cam),
    caja(0.14, 0.2, 3.07, 2.18, 2.75, 0, matMuros, cam),
  ];
  const forma = new THREE.Shape();
  forma.moveTo(-2.25, -1.675);
  forma.lineTo(2.25, -1.675);
  forma.lineTo(2.25, 1.675);
  forma.lineTo(-2.25, 1.675);
  forma.closePath();
  const hueco = new THREE.Path();
  hueco.absarc(SUM.x, -SUM.z, 0.17, 0, Math.PI * 2, true);
  forma.holes.push(hueco);
  const gPiso = new THREE.ExtrudeGeometry(forma, { depth: 0.25, bevelEnabled: false, curveSegments: 32 });
  gPiso.rotateX(-Math.PI / 2);
  gPiso.translate(0, -0.25, 0);
  malla(gPiso, std(0xb9b3a8, 0, 0.95), cam);
  caja(4.6, 0.05, 3.45, 0, -0.275, 0, std(0x9c978e, 0, 1), cam);
  ancla(cam, -1.3, 2.25, -1.2);

  // Pedestales con neopreno
  const ped = new THREE.Group();
  ped.userData.id = 'PED';
  const mP = std(0xbdb7ac, 0, 0.9), mN = std(0x1b1b1b, 0, 0.8);
  for (const [a, b] of [[-1.01, -0.56], [0.11, 0.98]]) {
    caja(b - a, 0.82, 0.52, (a + b) / 2, 0.41, 0, mP, ped);
    caja(b - a, 0.03, 0.52, (a + b) / 2, 0.835, 0, mN, ped);
  }
  ancla(ped, 0.545, 0.45, 0.45);

  // Escalera de pasos (muro z+, bajo la tapa)
  const esc = new THREE.Group();
  esc.userData.id = 'ESC';
  const zW = 1.425, geos = [];
  for (let i = 1; i <= 6; i++) {
    const y = 0.40 * i;
    const pata = new THREE.CylinderGeometry(0.0127, 0.0127, 0.2, 10).rotateX(Math.PI / 2);
    geos.push(pata.clone().translate(ESCALERA_X - 0.165, y, zW - 0.08));
    geos.push(pata.clone().translate(ESCALERA_X + 0.165, y, zW - 0.08));
    geos.push(new THREE.CylinderGeometry(0.0127, 0.0127, 0.33, 10).rotateZ(Math.PI / 2).translate(ESCALERA_X, y, zW - 0.17));
  }
  malla(mergeGeometries(geos), std(0xf08a00, 0.1, 0.55), esc);
  ancla(esc, ESCALERA_X, 1.3, zW - 0.35);

  // Sumidero de achique
  const sum = new THREE.Group();
  sum.userData.id = 'SUM';
  const mS = std(0x8f8a82, 0, 1, { side: THREE.DoubleSide });
  const tubo = malla(new THREE.CylinderGeometry(0.17, 0.17, 0.65, 32, 1, true), mS, sum);
  tubo.position.set(SUM.x, -0.325, SUM.z);
  const fondo = malla(new THREE.CircleGeometry(0.17, 32).rotateX(-Math.PI / 2), mS, sum);
  fondo.position.set(SUM.x, -0.60, SUM.z);
  const borde = malla(new THREE.RingGeometry(0.17, 0.215, 32).rotateX(-Math.PI / 2), std(0x6f6a62, 0, 1), sum);
  borde.position.set(SUM.x, 0.002, SUM.z);
  ancla(sum, SUM.x, 0.35, SUM.z);

  // Cubierta: losas removibles + tapa de acceso
  const cubierta = new THREE.Group();
  const losa = new THREE.Group();
  losa.userData.id = 'LOSA';
  const mL = std(0xc4beb3, 0, 0.95), mAcero = std(0x8d949c, 0.8, 0.35);
  for (let i = 0; i < 4; i++) {
    const a = -2.09 + i * 1.06, b = a + 1.03;
    const s = new THREE.Shape();
    s.moveTo(a, -1.515);
    s.lineTo(b, -1.515);
    s.lineTo(b, 1.515);
    s.lineTo(a, 1.515);
    s.closePath();
    if (TAPA.x > a && TAPA.x < b) {
      const h = new THREE.Path();
      h.absarc(TAPA.x, -TAPA.z, TAPA.r, 0, Math.PI * 2, true);
      s.holes.push(h);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 40 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 2.65, 0);
    malla(geo, mL, losa);
    const manija = malla(new THREE.TorusGeometry(0.06, 0.01, 8, 16, Math.PI), mAcero, losa);
    manija.position.set((a + b) / 2, 2.85, 0);
  }
  ancla(losa, -1.0, 3.1, 0);

  const tapa = new THREE.Group();
  tapa.userData.id = 'TAPA';
  const mT = std(0x3a3f46, 0.6, 0.45);
  const aro = malla(new THREE.CylinderGeometry(TAPA.r, TAPA.r, 0.2, 48, 1, true), std(0x3a3f46, 0.6, 0.45, { side: THREE.DoubleSide }), tapa);
  aro.position.set(TAPA.x, 2.75, TAPA.z);
  const disco = malla(new THREE.CylinderGeometry(TAPA.r - 0.015, TAPA.r - 0.015, 0.04, 48), mT, tapa);
  disco.position.set(TAPA.x, 2.83, TAPA.z);
  const agujeros = [];
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const x = i * 0.11 + (j % 2 ? 0.055 : 0), z = j * 0.095;
      if (Math.hypot(x, z) < 0.3) {
        agujeros.push(new THREE.CircleGeometry(0.032, 16).rotateX(-Math.PI / 2).translate(TAPA.x + x, 2.851, TAPA.z + z));
      }
    }
  }
  malla(mergeGeometries(agujeros), std(0x15181b, 0.2, 0.8), tapa);
  ancla(tapa, TAPA.x, 3.05, TAPA.z);

  cubierta.add(losa, tapa);

  return { grupos: [cam, ped, esc, sum, losa, tapa], cam, ped, esc, sum, cubierta, muros, matMuros };
}

// ---------------------------------------------------------------------------
// Ensamble completo
// ---------------------------------------------------------------------------
export function construirModelo() {
  const grupo = new THREE.Group();
  const accesorios = [];
  const agregar = (o, padre = grupo) => { padre.add(o); accesorios.push(o); return o; };

  // Un costado completo (entrada). La salida es el mismo conjunto en espejo.
  const costado = (padre, inst) => {
    agregar(construirPasamuro(inst), padre);
    agregar(construirTee(-1.64, -1.13, inst), padre);
    const xT = (-1.64 - 1.13) / 2, yB = EJE + 0.18;
    agregar(construirValvula3(xT, yB, inst), padre);
    agregar(construirVentosa(xT, yB + 0.203, inst), padre);
    agregar(construirNiple8(-1.13, -0.93, inst), padre);
    agregar(construirValvula8(-0.93, -0.64, inst), padre);
    agregar(construirUnion12(inst), padre);
    agregar(construirTuberia12(inst), padre);
  };
  costado(grupo, 'Aguas arriba (entrada)');
  const espejo = new THREE.Group();
  espejo.scale.x = -1;
  espejo.position.x = 0.01;
  grupo.add(espejo);
  costado(espejo, 'Aguas abajo (salida)');

  agregar(construirFiltro(-0.64, -0.12));
  agregar(construirDesmontaje(-0.12, 0.15));
  agregar(construirVRP(0.15, 0.65));

  const est = construirEstructura();
  grupo.add(est.cam, est.ped, est.esc, est.sum, est.cubierta);

  const flechas = [flecha(-4.15, EJE12 + 0.42), flecha(3.85, EJE12 + 0.42)];
  grupo.add(...flechas);

  return {
    grupo,
    accesorios,
    estructura: est.grupos,
    muros: est.muros,
    matMuros: est.matMuros,
    cubierta: est.cubierta,
    flechas,
  };
}
