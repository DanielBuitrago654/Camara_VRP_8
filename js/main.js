// Visor 3D / VR / AR de la cámara VRP 8"
// Modos:
//   normal    -> girar con el dedo o el mouse y tocar una pieza
//   vr        -> WebXR inmersivo (Meta Quest, Android con visor), escala 1:1 dentro de la cámara
//   ar        -> WebXR realidad aumentada (Android con ARCore), maqueta sobre el piso o una mesa
//   cardboard -> visor estéreo con giroscopio (cualquier celular, incluido iPhone)

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { StereoEffect } from 'three/addons/effects/StereoEffect.js';
import { construirModelo, EJE, PUNTO_VISITANTE } from './modelo.js';
import { crearGlobo, crearRotulo, crearFicha3D, filasDe } from './etiquetas.js';

const $ = (s) => document.querySelector(s);
const carga = $('#carga');

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------
let datos;
try {
  const r = await fetch('data/accesorios.json', { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status);
  datos = await r.json();
} catch (e) {
  carga.innerHTML = 'No se pudieron leer los datos.<br><small>Abre la página desde un servidor (iniciar_servidor.bat), no con doble clic sobre el archivo.</small>';
  throw e;
}
const info = new Map([...datos.accesorios, ...datos.complementos].map((d) => [d.id, d]));
$('#titulo').textContent = datos.proyecto.titulo;
$('#subtitulo').textContent = datos.proyecto.subtitulo;
$('#convenciones').textContent = datos.proyecto.convenciones;

// ---------------------------------------------------------------------------
// Escena
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true;
$('#escena').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FONDO = new THREE.Color(0xe6ebf1);
scene.background = FONDO;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.01, 60);
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a80, 1.0));
const sol = new THREE.DirectionalLight(0xffffff, 1.6);
sol.position.set(3, 7, 5);
scene.add(sol);

const raiz = new THREE.Group();
scene.add(raiz);
const modelo = construirModelo();
raiz.add(modelo.grupo);

const suelo = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0xd3d9e0, roughness: 1 }));
suelo.rotation.x = -Math.PI / 2;
suelo.position.y = -0.31;
raiz.add(suelo);

// Globos numerados (como en el plano)
modelo.grupo.updateMatrixWorld(true);
const globos = new THREE.Group();
raiz.add(globos);
for (const acc of modelo.accesorios) {
  const d = info.get(acc.userData.id);
  if (!d?.numero || !acc.userData.ancla) continue;
  const g = crearGlobo(d.numero);
  acc.userData.ancla.getWorldPosition(g.position);
  g.userData.objetivo = acc;
  globos.add(g);
}
const rotEntrada = crearRotulo('ENTRADA');
rotEntrada.position.set(-4.0, EJE + 0.72, 0);
const rotSalida = crearRotulo('SALIDA');
rotSalida.position.set(4.0, EJE + 0.72, 0);
raiz.add(rotEntrada, rotSalida);

// Ficha flotante (VR / visor / AR sin overlay)
const ficha3D = crearFicha3D();
scene.add(ficha3D.malla);

// Retícula de mirada (visor y VR sin controles)
const reticula = new THREE.Group();
const matRet = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false };
reticula.add(new THREE.Mesh(new THREE.RingGeometry(0.011, 0.017, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, ...matRet })));
const progreso = new THREE.Mesh(new THREE.CircleGeometry(0.011, 32), new THREE.MeshBasicMaterial({ color: 0xff9f1c, ...matRet }));
reticula.add(progreso);
reticula.traverse((o) => { o.renderOrder = 30; });
reticula.visible = false;
scene.add(reticula);

// Retícula de AR (dónde se va a ubicar la maqueta)
const reticulaAR = new THREE.Mesh(
  new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff }),
);
reticulaAR.matrixAutoUpdate = false;
reticulaAR.visible = false;
scene.add(reticulaAR);

// ---------------------------------------------------------------------------
// Controles de órbita (modo normal)
// ---------------------------------------------------------------------------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.92;
controls.minDistance = 0.4;
controls.maxDistance = 22;
const VISTA_INICIAL = { pos: new THREE.Vector3(3.6, 4.4, 5.4), target: new THREE.Vector3(0, 0.9, 0) };
// En pantallas verticales (celular) la cámara se aleja para que quepa todo el conjunto
function posVistaInicial() {
  const f = Math.pow(Math.max(1, 1.2 / camera.aspect), 0.75);
  return VISTA_INICIAL.pos.clone().sub(VISTA_INICIAL.target).multiplyScalar(f).add(VISTA_INICIAL.target);
}
camera.position.copy(posVistaInicial());
controls.target.copy(VISTA_INICIAL.target);
controls.update();

// ---------------------------------------------------------------------------
// Selección
// ---------------------------------------------------------------------------
let modo = 'normal';
let seleccion = null;
let hover = null;
const COLOR_SEL = 0xff9f1c, COLOR_HOVER = 0x4fc3ff;

function pintar(obj, color, k) {
  obj?.traverse((m) => {
    if (m.isMesh && m.material.emissive) {
      m.material.emissive.setHex(color);
      m.material.emissiveIntensity = k;
    }
  });
}

function setHover(obj) {
  if (obj === hover) return;
  if (hover && hover !== seleccion) pintar(hover, 0x000000, 0);
  hover = obj;
  if (hover && hover !== seleccion) pintar(hover, COLOR_HOVER, 0.35);
}

function seleccionar(obj) {
  if (seleccion) pintar(seleccion, 0x000000, 0);
  seleccion = obj;
  if (obj) {
    pintar(obj, COLOR_SEL, 0.6);
    mostrarFicha(obj);
  } else {
    ocultarFicha();
  }
  if (hover && hover !== seleccion) pintar(hover, COLOR_HOVER, 0.35);
  for (const li of document.querySelectorAll('#panel-lista button[data-id]')) {
    li.classList.toggle('activo', !!obj && li.dataset.id === obj.userData.id);
  }
}

const raycaster = new THREE.Raycaster();
const todosLosObjetivos = () => [...modelo.accesorios, ...(globos.visible ? globos.children : []), ...modelo.estructura];

function visibleEnCadena(o) {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}
function objetivoDe(o) {
  for (; o; o = o.parent) {
    if (o.userData.objetivo) return o.userData.objetivo;
    if (o.userData.id) return o;
  }
  return null;
}
const esMuroTranslucido = (o) => o.material?.transparent && o.material.opacity < 0.9 && objetivoDe(o)?.userData.id === 'CAM';

// Lanza el rayo actual; los muros translúcidos no tapan a los accesorios que hay detrás
function lanzar() {
  const hits = raycaster.intersectObjects(todosLosObjetivos(), true).filter((h) => visibleEnCadena(h.object));
  if (!hits.length) return null;
  const h = hits.find((x) => !esMuroTranslucido(x.object)) ?? hits[0];
  return { obj: objetivoDe(h.object), dist: h.distance };
}

// ---------------------------------------------------------------------------
// Ficha HTML
// ---------------------------------------------------------------------------
const panelFicha = $('#panel-ficha');
const fichaAR = panelFicha.cloneNode(true);
fichaAR.id = 'ar-ficha';
fichaAR.classList.add('ui-ar');
$('#capa-ar').appendChild(fichaAR);
for (const f of [panelFicha, fichaAR]) f.querySelector('.cerrar').addEventListener('click', () => seleccionar(null));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function rellenarFicha(el, d, inst) {
  el.querySelector('.f-num').textContent = d.numero ?? '•';
  el.querySelector('.f-nombre').textContent = d.nombre;
  el.querySelector('.f-inst').textContent = inst || '';
  el.querySelector('.f-datos').innerHTML = filasDe(d).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  el.querySelector('.f-desc').textContent = d.descripcion ?? '';
  const nota = el.querySelector('.f-nota');
  nota.textContent = d.nota ?? '';
  nota.hidden = !d.nota;
  el.hidden = false;
}

function mostrarFicha(obj) {
  const d = info.get(obj.userData.id);
  if (!d) return;
  rellenarFicha(panelFicha, d, obj.userData.instancia);
  rellenarFicha(fichaAR, d, obj.userData.instancia);
  ficha3D.actualizar(d, obj.userData.instancia);
}
function ocultarFicha() {
  panelFicha.hidden = true;
  fichaAR.hidden = true;
  ficha3D.malla.visible = false;
}

// ---------------------------------------------------------------------------
// Lista de accesorios
// ---------------------------------------------------------------------------
const instancias = (id) => [...modelo.accesorios, ...modelo.estructura].filter((o) => o.userData.id === id);
const ciclo = new Map();

function itemLista(d) {
  const li = document.createElement('li');
  const extra = [d.diametro, d.cantidad ? `${d.cantidad} und` : null].filter(Boolean).join(' · ');
  li.innerHTML = `<button data-id="${esc(d.id)}"><span class="num">${esc(d.numero ?? '•')}</span><span class="txt">${esc(d.nombre)}<small>${esc(extra)}</small></span></button>`;
  li.querySelector('button').addEventListener('click', () => {
    const objs = instancias(d.id);
    if (!objs.length) return;
    const i = seleccion?.userData.id === d.id ? ((ciclo.get(d.id) ?? 0) + 1) % objs.length : 0;
    ciclo.set(d.id, i);
    seleccionar(objs[i]);
    enfocar(objs[i]);
    if (matchMedia('(max-width: 760px)').matches) $('#panel-lista').classList.remove('abierto');
  });
  return li;
}
for (const d of datos.accesorios) $('#lista-acc').appendChild(itemLista(d));
for (const d of datos.complementos) $('#lista-otros').appendChild(itemLista(d));
$('#btn-lista').addEventListener('click', () => $('#panel-lista').classList.toggle('abierto'));

// Animación suave de la cámara hacia una pieza
let foco = null;
function irA(pos, target) {
  foco = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, k: 0 };
}
function enfocar(obj) {
  if (modo !== 'normal') return;
  const box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length(), 0.5);
  const dir = camera.position.clone().sub(controls.target).normalize();
  irA(c.clone().addScaledVector(dir, r * 1.6 + 0.9), c);
}
function animarFoco(dt) {
  if (!foco) return;
  foco.k = Math.min(1, foco.k + dt / 0.7);
  const e = 1 - Math.pow(1 - foco.k, 3);
  camera.position.lerpVectors(foco.p0, foco.p1, e);
  controls.target.lerpVectors(foco.t0, foco.t1, e);
  if (foco.k >= 1) foco = null;
}

// ---------------------------------------------------------------------------
// Botones de vista
// ---------------------------------------------------------------------------
const ESTADOS_MUROS = ['translúcidos', 'opacos', 'ocultos'];
let iMuros = 0;
function aplicarMuros() {
  const m = ESTADOS_MUROS[iMuros];
  const mat = modelo.matMuros;
  mat.transparent = m === 'translúcidos';
  mat.opacity = m === 'translúcidos' ? 0.3 : 1;
  mat.depthWrite = m !== 'translúcidos';
  mat.needsUpdate = true;
  for (const mm of modelo.muros) mm.visible = m !== 'ocultos';
  $('#btn-muros').textContent = `Muros: ${m}`;
}
function ciclarMuros() {
  iMuros = (iMuros + 1) % ESTADOS_MUROS.length;
  aplicarMuros();
}
$('#btn-muros').addEventListener('click', ciclarMuros);

modelo.cubierta.visible = false;
$('#btn-losa').addEventListener('click', (e) => {
  modelo.cubierta.visible = !modelo.cubierta.visible;
  e.currentTarget.textContent = `Cubierta: ${modelo.cubierta.visible ? 'visible' : 'oculta'}`;
});
$('#btn-numeros').addEventListener('click', (e) => {
  globos.visible = !globos.visible;
  e.currentTarget.textContent = `Números: ${globos.visible ? 'sí' : 'no'}`;
});
$('#btn-vista').addEventListener('click', () => irA(posVistaInicial(), VISTA_INICIAL.target.clone()));

function aviso(texto, ms = 4500) {
  const a = $('#aviso');
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => { a.hidden = true; }, ms);
}

// ---------------------------------------------------------------------------
// Puntero (modo normal y visor)
// ---------------------------------------------------------------------------
const puntero = new THREE.Vector2();
let abajo = null;
function rayoDesdePuntero(e) {
  const r = renderer.domElement.getBoundingClientRect();
  puntero.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(puntero, camera);
}
renderer.domElement.addEventListener('pointerdown', (e) => {
  abajo = { x: e.clientX, y: e.clientY };
  foco = null;
  if (modo === 'camara') {
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 2) { // empieza un pellizco: no cuenta como toque ni como giro
      pellizco = { d0: Math.max(distanciaToques(), 1), k0: kCam };
      abajo = null;
    }
  }
});
function soltarToque(e) {
  if (toques.delete(e.pointerId) && toques.size === 0) pellizco = null;
}
renderer.domElement.addEventListener('pointercancel', (e) => {
  soltarToque(e);
  abajo = null;
});
renderer.domElement.addEventListener('pointerup', (e) => {
  soltarToque(e);
  if (!abajo) return;
  const d = Math.hypot(e.clientX - abajo.x, e.clientY - abajo.y);
  abajo = null;
  if (d > 6) return;
  if (modo === 'normal' || modo === 'camara') {
    rayoDesdePuntero(e);
    seleccionar(lanzar()?.obj ?? null);
  } else if (modo === 'cardboard') {
    if (objMirada) seleccionar(objMirada);
  }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  // Desplazamiento desde el último evento (movementX no siempre viene en pantallas táctiles)
  let dx = 0, dy = 0;
  if (abajo) {
    dx = e.clientX - (abajo.ux ?? abajo.x);
    dy = e.clientY - (abajo.uy ?? abajo.y);
    abajo.ux = e.clientX;
    abajo.uy = e.clientY;
  }
  if (modo === 'camara') {
    if (toques.has(e.pointerId)) toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pellizco && toques.size >= 2) { // dos dedos: cambiar la escala
      kCam = THREE.MathUtils.clamp(pellizco.k0 * (distanciaToques() / pellizco.d0), K_MIN, K_MAX);
      ubicarMaquetaCamara();
      return;
    }
    if (abajo) raiz.rotation.y += dx * 0.01; // un dedo: girar la maqueta sobre su eje vertical
    return;
  }
  if (modo === 'cardboard' && abajo && !qDisp) { // sin giroscopio: arrastrar para mirar
    mirarManual.yaw -= dx * 0.005;
    mirarManual.pitch = THREE.MathUtils.clamp(mirarManual.pitch - dy * 0.005, -1.4, 1.4);
    return;
  }
  if (modo !== 'normal' || e.pointerType !== 'mouse') return;
  rayoDesdePuntero(e);
  const r = lanzar();
  setHover(r?.obj ?? null);
  renderer.domElement.style.cursor = r?.obj ? 'pointer' : '';
});

// ---------------------------------------------------------------------------
// Estado de la cámara al entrar / salir de los modos inmersivos
// ---------------------------------------------------------------------------
let camGuardada = null;
function guardarCamara() {
  camGuardada = { pos: camera.position.clone(), quat: camera.quaternion.clone(), target: controls.target.clone(), fov: camera.fov };
}
function restaurarCamara() {
  if (!camGuardada) return;
  camera.position.copy(camGuardada.pos);
  camera.quaternion.copy(camGuardada.quat);
  camera.fov = camGuardada.fov;
  controls.target.copy(camGuardada.target);
  redimensionar();
  controls.update();
}
function ponerModo(m) {
  modo = m;
  document.body.dataset.modo = m;
  controls.enabled = m === 'normal';
  setHover(null);
}

// ---------------------------------------------------------------------------
// WebXR: VR
// ---------------------------------------------------------------------------
const controles = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  c.addEventListener('connected', (e) => {
    c.userData.modoRayo = e.data.targetRayMode;
    if (e.data.targetRayMode === 'tracked-pointer') {
      const linea = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
        new THREE.LineBasicMaterial({ color: 0xffffff }),
      );
      linea.name = 'rayo';
      linea.scale.z = 4;
      c.add(linea);
    }
  });
  c.addEventListener('disconnected', () => { c.userData.modoRayo = null; c.clear(); });
  c.addEventListener('select', () => alSeleccionarXR(c));
  c.addEventListener('squeezestart', ciclarMuros);
  scene.add(c);
  return c;
});
const hayPuntero = () => controles.some((c) => c.userData.modoRayo === 'tracked-pointer');

const mRot = new THREE.Matrix4();
function rayoDesdeControl(c) {
  mRot.identity().extractRotation(c.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(mRot);
  raycaster.camera = renderer.xr.getCamera();
}

function alSeleccionarXR(c) {
  if (modo === 'ar' && !colocado) { colocarAR(); return; }
  rayoDesdeControl(c);
  seleccionar(lanzar()?.obj ?? null);
}

async function entrarVR() {
  try {
    const sesion = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    let tipo = 'local-floor';
    try { await sesion.requestReferenceSpace('local-floor'); } catch { tipo = 'local'; }
    renderer.xr.setReferenceSpaceType(tipo);
    guardarCamara();
    await renderer.xr.setSession(sesion);
    ponerModo('vr');
    // La persona queda de pie dentro de la cámara, junto a la escalera, mirando la tubería
    raiz.scale.setScalar(1);
    raiz.rotation.set(0, 0, 0);
    raiz.position.set(-PUNTO_VISITANTE.x, tipo === 'local' ? -1.6 : 0, -PUNTO_VISITANTE.z);
    sesion.addEventListener('end', alSalirXR);
  } catch (err) {
    aviso(`No fue posible iniciar la VR: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// WebXR: AR
// ---------------------------------------------------------------------------
const ESCALAS_AR = [{ k: 0.05, txt: '1:20' }, { k: 0.1, txt: '1:10' }, { k: 1, txt: '1:1' }];
let iEscala = 1, colocado = false, fuenteHit = null, arConOverlay = false;
const btnEscala = $('#ar-escala');

function mensajeAR(t) { $('#ar-mensaje').textContent = t; }
function mensajeUbicar() {
  mensajeAR(fuenteHit
    ? 'Apunta al piso o a una mesa hasta ver el círculo y toca la pantalla para ubicar la cámara.'
    : 'Este celular no detecta superficies: toca la pantalla para poner la maqueta frente a ti.');
}

// Configuraciones de AR de la más completa a la más simple. Algunos celulares dicen soportar AR
// pero rechazan la detección de superficies (hit-test) o la capa de botones (dom-overlay), y el
// navegador responde "The specified session configuration is not supported".
const CONFIGS_AR = [
  () => ({ requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: $('#capa-ar') } }),
  () => ({ optionalFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: $('#capa-ar') } }),
  () => ({ optionalFeatures: ['hit-test'] }),
  () => ({}),
];
let iConfigAR = 0; // se recuerda la última que funcionó o la siguiente por probar

async function pedirSesionAR() {
  let ultimo;
  for (let i = iConfigAR; i < CONFIGS_AR.length; i++) {
    try {
      const s = await navigator.xr.requestSession('immersive-ar', CONFIGS_AR[i]());
      iConfigAR = i;
      return s;
    } catch (err) {
      ultimo = err;
      if (err.name !== 'NotSupportedError') break; // p. ej. se perdió el toque del usuario: reintentar
      iConfigAR = Math.min(i + 1, CONFIGS_AR.length - 1);
    }
  }
  throw ultimo;
}

async function entrarAR() {
  document.body.dataset.modo = 'ar'; // la capa debe estar visible antes de pedir dom-overlay
  let sesion;
  try {
    sesion = await pedirSesionAR();
  } catch (err) {
    document.body.dataset.modo = modo;
    const extra = err.name === 'NotSupportedError'
      ? ' Revisa que Chrome y "Servicios de Google Play para RA" (ARCore) estén instalados y actualizados.'
      : ' Vuelve a tocar "Ver en AR".';
    aviso(`No fue posible iniciar la AR (${err.name}): ${String(err.message).replace(/\.$/, '')}.${extra}`, 10000);
    return;
  }
  try {
    sesion.addEventListener('end', alSalirXR);
    renderer.xr.setReferenceSpaceType('local');
    guardarCamara();
    await renderer.xr.setSession(sesion);
    ponerModo('ar');
    scene.background = null;
    suelo.visible = false;
    raiz.visible = false;
    colocado = false;
    raiz.scale.setScalar(ESCALAS_AR[iEscala].k);
    arConOverlay = !!sesion.domOverlayState;
    fuenteHit = null;
    try {
      const visor = await sesion.requestReferenceSpace('viewer');
      fuenteHit = (await sesion.requestHitTestSource?.({ space: visor })) ?? null;
    } catch {
      fuenteHit = null; // sin detección de superficies: se ubica frente a la persona
    }
    mensajeUbicar();
  } catch (err) {
    aviso(`No fue posible iniciar la AR (${err.name}): ${err.message}`, 10000);
    sesion.end().catch(() => {});
  }
}

const vTmp = new THREE.Vector3();
function colocarAR() {
  const k = ESCALAS_AR[iEscala].k;
  let p;
  if (fuenteHit) {
    if (!reticulaAR.visible) return;
    p = new THREE.Vector3().setFromMatrixPosition(reticulaAR.matrix);
  } else {
    // Sin detección de superficies: al frente y un poco por debajo de los ojos (a 1:1, en el piso aprox.)
    const adelante = new THREE.Vector3(camDir.x, 0, camDir.z);
    if (adelante.lengthSq() < 1e-4) adelante.set(0, 0, -1);
    adelante.normalize();
    p = camPos.clone().addScaledVector(adelante, k < 1 ? 0.8 : 3.0);
    p.y -= k < 1 ? 0.5 : 1.5;
  }
  // A escala reducida la maqueta se apoya por debajo de la placa de fondo; a 1:1 el fondo queda en el piso
  raiz.position.copy(p).add(vTmp.set(0, k < 1 ? 0.30 * k : 0, 0));
  raiz.rotation.set(0, Math.atan2(camPos.x - p.x, camPos.z - p.z), 0);
  raiz.visible = true;
  colocado = true;
  reticulaAR.visible = false;
  mensajeAR('Toca un accesorio para ver su ficha.');
}

$('#ar-salir').addEventListener('click', () => renderer.xr.getSession()?.end());
$('#ar-reubicar').addEventListener('click', () => {
  colocado = false;
  raiz.visible = false;
  mensajeUbicar();
});
btnEscala.addEventListener('click', () => {
  iEscala = (iEscala + 1) % ESCALAS_AR.length;
  btnEscala.textContent = `Escala ${ESCALAS_AR[iEscala].txt}`;
  raiz.scale.setScalar(ESCALAS_AR[iEscala].k);
  colocado = false;
  raiz.visible = false;
  mensajeUbicar();
});
btnEscala.textContent = `Escala ${ESCALAS_AR[iEscala].txt}`;
// Que los toques sobre los botones y la ficha no cuenten como selección en la escena
for (const el of document.querySelectorAll('#capa-ar .ui-ar')) {
  el.addEventListener('beforexrselect', (e) => e.preventDefault());
}

function alSalirXR() {
  fuenteHit?.cancel?.();
  fuenteHit = null;
  reticulaAR.visible = false;
  scene.background = FONDO;
  suelo.visible = true;
  raiz.visible = true;
  raiz.position.set(0, 0, 0);
  raiz.rotation.set(0, 0, 0);
  raiz.scale.setScalar(1);
  ponerModo('normal');
  ficha3D.malla.visible = false;
  restaurarCamara();
}

// ---------------------------------------------------------------------------
// Visor Cardboard (estéreo + giroscopio), funciona también en iPhone
// ---------------------------------------------------------------------------
const estereo = new StereoEffect(renderer);
estereo.setEyeSeparation(0.064);
let qDisp = null;
const qYaw = new THREE.Quaternion();
const mirarManual = { yaw: 0, pitch: 0 };
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const q0 = new THREE.Quaternion();
const eul = new THREE.Euler();

function alOrientar(e) {
  if (e.alpha == null) return;
  const rad = THREE.MathUtils.degToRad;
  const orient = rad(screen.orientation?.angle ?? window.orientation ?? 0);
  const primero = !qDisp;
  qDisp ??= new THREE.Quaternion();
  eul.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), 'YXZ');
  qDisp.setFromEuler(eul).multiply(q1).multiply(q0.setFromAxisAngle(Z, -orient));
  if (primero) centrar();
}
function centrar() {
  if (!qDisp) { mirarManual.yaw = 0; mirarManual.pitch = 0; return; }
  const e = new THREE.Euler().setFromQuaternion(qDisp, 'YXZ');
  qYaw.setFromAxisAngle(Y, -e.y);
}

function entrarCardboard() {
  // El permiso del giroscopio (iPhone y Chrome reciente) y la pantalla completa deben pedirse
  // dentro del toque del usuario; se piden sin esperar para no bloquear la entrada al modo.
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission()
      .then((r) => { if (r !== 'granted') aviso('Sin permiso del giroscopio: arrastra para mirar.'); })
      .catch(() => { /* sin permiso: queda el arrastre */ });
  }
  Promise.resolve(document.documentElement.requestFullscreen?.())
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => { /* opcional */ });
  guardarCamara();
  ponerModo('cardboard');
  qDisp = null;
  mirarManual.yaw = 0;
  mirarManual.pitch = 0;
  camera.position.set(PUNTO_VISITANTE.x, 1.6, PUNTO_VISITANTE.z);
  camera.quaternion.identity();
  camera.fov = 75;
  window.addEventListener('deviceorientation', alOrientar);
  redimensionar();
}
function salirCardboard() {
  window.removeEventListener('deviceorientation', alOrientar);
  if (document.fullscreenElement) document.exitFullscreen?.();
  try { screen.orientation?.unlock?.(); } catch { /* opcional */ }
  ponerModo('normal');
  ficha3D.malla.visible = false;
  reticula.visible = false;
  restaurarCamara();
}
$('#cb-salir').addEventListener('click', salirCardboard);
$('#cb-centrar').addEventListener('click', centrar);

// ---------------------------------------------------------------------------
// AR con cámara: video de la cámara trasera + giroscopio (no necesita ARCore).
// La maqueta queda fija frente a la persona y se mantiene en su sitio al girar
// el celular, pero no se ancla a la mesa ni responde al caminar.
// ---------------------------------------------------------------------------
const ESCALAS_CAM = [0.05, 0.1, 0.2, 0.5, 1]; // 1:20, 1:10, 1:5, 1:2 y 1:1 (tamaño real)
const K_MIN = 0.03, K_MAX = 1;
let kCam = 0.1;
let flujoCamara = null;
const btnEscalaCam = $('#cam-escala');

// Pellizco con dos dedos para cambiar la escala libremente
const toques = new Map();
let pellizco = null;
function distanciaToques() {
  const [a, b] = [...toques.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function ubicarMaquetaCamara() {
  const k = kCam;
  raiz.scale.setScalar(k);
  // Al subir la escala la maqueta se ve más grande; la distancia (radio de la cámara + 0.7 m)
  // evita que al girarla con el dedo quede encima de la persona.
  const dist = 0.7 + 2.8 * k;
  // Maquetas pequeñas: un poco bajo los ojos (deja espacio para la ficha).
  // Escalas grandes: van bajando hasta que a 1:1 el fondo de la cámara queda cerca del piso.
  const y = k <= 0.2 ? -0.05 - 1.0 * k : -0.25 - (k - 0.2) * 1.6;
  raiz.position.set(0, y, -dist);
  escalarGlobos(THREE.MathUtils.clamp(0.25 / k, 1, 2.5)); // a escala reducida los números se verían diminutos
  btnEscalaCam.textContent = `Escala 1:${Math.round(1 / k)}`;
}
function escalarGlobos(f) {
  for (const g of globos.children) g.scale.set(0.11 * f, 0.11 * f, 1);
}

async function entrarCamara() {
  // El permiso del giroscopio debe pedirse dentro del toque, antes de cualquier espera
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission()
      .then((r) => { if (r !== 'granted') aviso('Sin permiso del giroscopio: la maqueta no seguirá el movimiento del celular.', 6000); })
      .catch(() => { /* sin giroscopio */ });
  }
  try {
    flujoCamara = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (err) {
    aviso(err.name === 'NotAllowedError'
      ? 'Permite el acceso a la cámara para usar este modo.'
      : `No fue posible abrir la cámara (${err.name}).`, 7000);
    return;
  }
  const video = $('#video-camara');
  video.srcObject = flujoCamara;
  video.play().catch(() => { /* se reproduce al primer toque */ });
  guardarCamara();
  ponerModo('camara');
  scene.background = null;
  suelo.visible = false;
  camera.position.set(0, 0, 0);
  camera.quaternion.identity();
  qDisp = null;
  qYaw.identity();
  window.addEventListener('deviceorientation', alOrientar);
  ubicarMaquetaCamara();
  raiz.rotation.set(0, -0.45, 0);
  redimensionar();
}

function salirCamara() {
  window.removeEventListener('deviceorientation', alOrientar);
  flujoCamara?.getTracks().forEach((t) => t.stop());
  flujoCamara = null;
  $('#video-camara').srcObject = null;
  toques.clear();
  pellizco = null;
  escalarGlobos(1);
  raiz.position.set(0, 0, 0);
  raiz.rotation.set(0, 0, 0);
  raiz.scale.setScalar(1);
  scene.background = FONDO;
  suelo.visible = true;
  ponerModo('normal');
  restaurarCamara();
}

$('#cam-salir').addEventListener('click', salirCamara);
$('#cam-centrar').addEventListener('click', centrar);
btnEscalaCam.addEventListener('click', () => {
  // Siguiente escala predefinida más grande que la actual; después de 1:1 vuelve a 1:20
  kCam = ESCALAS_CAM.find((k) => k > kCam * 1.01) ?? ESCALAS_CAM[0];
  ubicarMaquetaCamara();
});

// ---------------------------------------------------------------------------
// Mirada sostenida: seleccionar mirando una pieza 1.5 s
// ---------------------------------------------------------------------------
const camPos = new THREE.Vector3(), camQuat = new THREE.Quaternion(), camDir = new THREE.Vector3();
let objMirada = null, tMirada = 0;
const T_MIRADA = 1.5;
const SIN_MIRADA = new Set(['CAM', 'LOSA']);

function poseCamara() {
  if (renderer.xr.isPresenting) {
    const xc = renderer.xr.getCamera();
    const ref = xc.cameras?.[0] ?? xc;
    camPos.copy(ref.position);
    camQuat.copy(ref.quaternion);
  } else {
    camPos.copy(camera.position);
    camQuat.copy(camera.quaternion);
  }
  camDir.set(0, 0, -1).applyQuaternion(camQuat);
}

function actualizarMirada(dt) {
  const activa = modo === 'cardboard' || (modo === 'vr' && !hayPuntero());
  reticula.visible = activa;
  if (!activa) return;
  raycaster.set(camPos, camDir);
  raycaster.camera = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  const r = lanzar();
  // Muros y cubierta se ven casi todo el tiempo: con la mirada no se seleccionan (con toque o gatillo sí)
  const obj = r?.obj && !SIN_MIRADA.has(r.obj.userData.id) ? r.obj : null;
  setHover(obj);
  if (obj && obj === objMirada && obj !== seleccion) tMirada += dt;
  else { tMirada = 0; objMirada = obj; }
  const p = obj && obj !== seleccion ? Math.min(tMirada / T_MIRADA, 1) : 0;
  progreso.scale.setScalar(Math.max(p, 0.001));
  if (p >= 1) { seleccionar(obj); tMirada = 0; }
  const dist = r ? Math.max(0.3, r.dist * 0.95) : 2;
  reticula.position.copy(camPos).addScaledVector(camDir, dist);
  reticula.quaternion.copy(camQuat);
  reticula.scale.setScalar(dist);
}

// Rayos de los controles (Quest): resaltar lo que apuntan
function actualizarRayos() {
  let tocado = null;
  for (const c of controles) {
    if (c.userData.modoRayo !== 'tracked-pointer') continue;
    rayoDesdeControl(c);
    const r = lanzar();
    const linea = c.getObjectByName('rayo');
    if (linea) linea.scale.z = r ? r.dist : 4;
    tocado ??= r?.obj ?? null;
  }
  if (hayPuntero()) setHover(tocado);
}

function actualizarHitTest(frame) {
  if (!frame || !fuenteHit || colocado) return;
  const res = frame.getHitTestResults(fuenteHit);
  if (res.length) {
    const pose = res[0].getPose(renderer.xr.getReferenceSpace());
    reticulaAR.visible = true;
    reticulaAR.matrix.fromArray(pose.transform.matrix);
  } else {
    reticulaAR.visible = false;
  }
}

// Ficha 3D: sobre la pieza seleccionada, mirando a la persona
const cajaSel = new THREE.Box3();
function actualizarFicha3D() {
  const mostrar = !!seleccion && (modo === 'vr' || modo === 'cardboard' || (modo === 'ar' && !arConOverlay));
  ficha3D.malla.visible = mostrar;
  if (!mostrar) return;
  const k = modo === 'ar' ? Math.max(ESCALAS_AR[iEscala].k, 0.25) : 1;
  // Justo encima de la pieza, sin taparla
  cajaSel.setFromObject(seleccion);
  const p = cajaSel.getCenter(vTmp);
  p.y = cajaSel.max.y + 0.26 * k;
  // Que no quede demasiado lejos para leerla
  const d = p.distanceTo(camPos);
  const max = 2.2 * k;
  if (d > max) p.sub(camPos).multiplyScalar(max / d).add(camPos);
  ficha3D.malla.position.copy(p);
  ficha3D.malla.scale.setScalar(k);
  ficha3D.malla.lookAt(camPos);
}

// ---------------------------------------------------------------------------
// Bucle
// ---------------------------------------------------------------------------
function redimensionar() {
  const w = innerWidth, h = innerHeight;
  if (renderer.xr.isPresenting) return;
  camera.aspect = modo === 'cardboard' ? w / 2 / h : w / h;
  // En "AR con cámara" el campo de visión se acerca al de la cámara trasera de un celular
  if (modo === 'camara') camera.fov = camera.aspect < 1 ? 62 : 42;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (modo === 'cardboard') estereo.setSize(w, h);
}
addEventListener('resize', redimensionar);

const reloj = new THREE.Clock();
let primerCuadro = true;
renderer.setAnimationLoop((t, frame) => {
  const dt = Math.min(reloj.getDelta(), 0.1);
  if (modo === 'normal') {
    animarFoco(dt);
    controls.update();
  } else if (modo === 'cardboard') {
    if (qDisp) camera.quaternion.copy(qYaw).multiply(qDisp);
    else camera.quaternion.setFromEuler(eul.set(mirarManual.pitch, mirarManual.yaw, 0, 'YXZ'));
  } else if (modo === 'camara') {
    if (qDisp) camera.quaternion.copy(qYaw).multiply(qDisp);
  }
  poseCamara();
  if (modo === 'ar') actualizarHitTest(frame);
  if (modo === 'vr') actualizarRayos();
  actualizarMirada(dt);
  actualizarFicha3D();

  if (modo === 'cardboard') estereo.render(scene, camera);
  else renderer.render(scene, camera);

  if (primerCuadro) {
    primerCuadro = false;
    carga.hidden = true;
  }
});

// ---------------------------------------------------------------------------
// Botones de modo según lo que soporte el dispositivo
// ---------------------------------------------------------------------------
async function revisarSoporte() {
  const btnVR = $('#btn-vr'), btnAR = $('#btn-ar');
  btnVR.addEventListener('click', entrarVR);
  btnAR.addEventListener('click', entrarAR);
  $('#btn-cardboard').addEventListener('click', entrarCardboard);
  const btnCam = $('#btn-camara');
  btnCam.addEventListener('click', entrarCamara);
  const hayCamara = !!navigator.mediaDevices?.getUserMedia;
  btnCam.disabled = !hayCamara;
  btnCam.title = hayCamara
    ? 'Ver la maqueta sobre la imagen de la cámara (no necesita ARCore)'
    : 'Requiere HTTPS (GitHub Pages o túnel) y un navegador con acceso a la cámara';
  const xr = navigator.xr;
  const vr = xr ? await xr.isSessionSupported('immersive-vr').catch(() => false) : false;
  const ar = xr ? await xr.isSessionSupported('immersive-ar').catch(() => false) : false;
  const motivo = window.isSecureContext ? 'Este navegador o equipo no lo soporta' : 'Requiere HTTPS (GitHub Pages o ngrok)';
  btnVR.disabled = !vr;
  btnVR.title = vr ? 'Entrar a la cámara en realidad virtual' : motivo;
  btnAR.disabled = !ar;
  btnAR.title = ar ? 'Ubicar la cámara en tu entorno' : motivo;
  if (!vr) btnVR.textContent = 'VR no disponible';
  if (!ar) btnAR.textContent = 'AR no disponible';
}
revisarSoporte();
aplicarMuros();

// Acceso para depurar desde la consola
window.visor = { scene, camera, modelo, seleccionar, info };
